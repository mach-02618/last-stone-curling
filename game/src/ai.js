// The Glacier skip: it searches real shots through the same physics the
// player throws with, then adds a seeded wobble so it is beatable.
// Draws, guards, freezes and takeouts all compete in one evaluation.

import { SHEET, scoreEnd, simulateThrow, speedToWeight } from "./physics.js";

// How good is this settled sheet for `team`? Points now, plus shape:
// shot stone, guards on the centre line, and cover for the next throw.
export function evaluateSheet(stones, team, throwsLeftForTeam) {
  const opp = team === "ember" ? "glacier" : "ember";
  const scored = scoreEnd(stones);
  let value = 0;
  if (scored.team === team) value += scored.points * 10;
  if (scored.team === opp) value -= scored.points * 10;
  for (const s of stones) {
    if (s.out) continue;
    const dist = Math.hypot(s.x - SHEET.houseX, s.y);
    const mine = s.team === team;
    if (dist <= SHEET.houseR + SHEET.stoneR) value += (mine ? 1 : -1) * (3.2 - dist);
    // A centre guard in front of the house is a plan, not clutter.
    if (s.x > SHEET.hogX && s.x < SHEET.houseX - SHEET.houseR && Math.abs(s.y) < 0.55) {
      value += mine ? 1.1 : -1.1;
    }
  }
  // Hammer thinking: with the last stone still to come, a blank is fine.
  if (throwsLeftForTeam > 0 && scored.team === null) value += 0.6;
  return value;
}

function aimAt(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

// Candidate shots: draws to spots in/around the house, guards, and a
// takeout line at every opposing stone that matters. Curl is compensated
// by aiming off-line against the chosen turn.
export function candidateShots(stones, team) {
  const shots = [];
  const drawSpots = [
    [SHEET.houseX, 0], [SHEET.houseX - 0.7, 0.45], [SHEET.houseX - 0.7, -0.45],
    [SHEET.houseX + 0.55, 0.5], [SHEET.houseX + 0.55, -0.5],
    [SHEET.houseX - 1.25, 0], [SHEET.houseX - 0.2, 0.95], [SHEET.houseX - 0.2, -0.95],
  ];
  for (const [tx, ty] of drawSpots) {
    for (const spin of [-0.8, 0.8]) {
      const travel = Math.hypot(tx - SHEET.hackX, ty);
      const speed = Math.sqrt(2 * 0.85 * travel) * 1.005;
      shots.push({
        team, spin, kind: "draw",
        angle: aimAt(SHEET.hackX, 0, tx, ty - spin * 0.85),
        weight: speedToWeight(speed),
      });
    }
  }
  for (const gy of [0, 0.5, -0.5]) {
    const gx = SHEET.houseX - 3.1;
    const speed = Math.sqrt(2 * 0.85 * (gx - SHEET.hackX));
    shots.push({
      team, spin: gy >= 0 ? 0.7 : -0.7, kind: "guard",
      angle: aimAt(SHEET.hackX, 0, gx, gy - Math.sign(gy || 1) * 0.6),
      weight: speedToWeight(speed),
    });
  }
  for (const s of stones) {
    if (s.out || s.team === team) continue;
    const dist = Math.hypot(s.x - SHEET.houseX, s.y);
    if (dist > SHEET.houseR + 1.1) continue;
    for (const spin of [-0.35, 0.35]) {
      shots.push({
        team, spin, kind: "takeout",
        angle: aimAt(SHEET.hackX, 0, s.x, s.y - spin * 0.35),
        weight: 84,
      });
      shots.push({
        team, spin, kind: "hit-and-roll",
        angle: aimAt(SHEET.hackX, 0, s.x - 0.16, s.y - spin * 0.35),
        weight: 66,
      });
    }
  }
  return shots;
}

// Pick the best simulated shot, then wobble it with the seeded rng.
// `skill` 0..1: the demo skips are sharp, Glacier in a match is human.
export function chooseShot(stones, team, rng, options = {}) {
  const skill = options.skill ?? 0.72;
  const throwsLeft = options.throwsLeft ?? 0;
  let best = null;
  for (const shot of candidateShots(stones, team)) {
    const result = simulateThrow(stones, shot, { dt: 1 / 120 });
    const value = evaluateSheet(result.stones, team, throwsLeft)
      + (result.delivered.out ? -2.5 : 0);
    if (!best || value > best.value) best = { shot, value };
  }
  const wobble = 1 - skill;
  const angle = best.shot.angle + (rng() - 0.5) * 0.011 * wobble * 3;
  const weight = Math.max(5, Math.min(100, best.shot.weight + (rng() - 0.5) * 9 * wobble));
  // Sweep a draw that looks light; never sweep a takeout off its line.
  const sweepUntil = best.shot.kind === "draw" && rng() < 0.55 ? 3.2 : -1;
  return { team, angle, weight, spin: best.shot.spin, kind: best.shot.kind, sweepUntil };
}

export const SHOT_CALLS = {
  draw: "Draw to the house",
  guard: "Guard up front",
  takeout: "Takeout!",
  "hit-and-roll": "Hit and roll",
};
