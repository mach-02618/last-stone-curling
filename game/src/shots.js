// Screenshot presets (?shot=cover|sweep|house|settlement): composed match
// moments built with the game's own physics and renderer, so the four
// screenshots are real renders of the game itself. Trails are recorded
// from simulated throws, distances are measured by scoreEnd.

import { SHEET, makeStone, scoreEnd, simulateThrow } from "./physics.js";

function placed(team, x, y, angle = 0.6) {
  const s = makeStone(team, x, y);
  s.angle = angle;
  return s;
}

// Simulate a throw and keep its path up to a chosen point along the sheet,
// so a preset can freeze a stone mid-slide with its true brush trail.
function frozenThrow(team, shot, untilX) {
  const result = simulateThrow([], { team, ...shot }, { recordPath: true });
  const path = result.path.filter((p) => p.x <= untilX);
  const at = path[path.length - 1];
  const stone = placed(team, at.x, at.y, 1.2);
  stone.delivered = true;
  stone.vx = 3.4;
  stone.spin = shot.spin;
  return { stone, trail: path };
}

const LOG_TAIL = [
  "End 3 · Glacier draws to the 4-foot",
  "End 3 · Ember hit-and-roll sits shot",
  "End 3 · Glacier freezes on top",
];

export function buildShot(name) {
  if (name === "cover") {
    // End 3, last stone: Ember has the hammer, down 4–3, stone sliding
    // with the brushes on it and both teams counting in the house.
    const frozen = frozenThrow("ember", { angle: 0.012, weight: 53, spin: -0.8 }, 12.1);
    const stones = [
      placed("glacier", 19.38, 0.52, 0.4),
      placed("ember", 18.68, 0.34, 1.1),
      placed("glacier", 18.42, -0.82, 2.0),
      placed("ember", 19.12, -0.28, 0.2),
      placed("glacier", 19.95, -0.38, 1.6),
      placed("ember", 15.92, 0.24, 0.9),   // centre guard
      placed("glacier", 16.45, -0.78, 2.4),
      placed("ember", 20.35, 0.92, 0.5),
      placed("glacier", 17.55, 1.18, 1.9),
      frozen.stone,
    ];
    return {
      end: 3, score: { ember: 4, glacier: 3 }, hammer: "ember",
      thrown: { ember: 5, glacier: 6 }, turnTeam: "ember",
      stones, trail: frozen.trail, sweepers: frozen.stone,
      callout: "LAST STONE — sweep, curl, steal the house!",
      shotTitle: "Last stone · Ember",
      shotCall: "Up 4–3 with the hammer: sweep it past the guard and sit two.",
      log: LOG_TAIL, camera: "full", steps: 41280,
    };
  }
  if (name === "sweep") {
    // Brushes down on a draw that has to carry past the guard.
    const frozen = frozenThrow("ember", { angle: -0.004, weight: 51, spin: 0.8, sweepUntil: 99 }, 16.55);
    const stones = [
      placed("glacier", 19.3, -0.45, 0.7),
      placed("ember", 18.6, -0.95, 1.4),
      placed("glacier", 15.95, 0.18, 2.1),  // the guard to beat
      placed("ember", 19.75, 0.72, 0.3),
      placed("glacier", 18.15, 0.88, 1.8),
      frozen.stone,
    ];
    return {
      end: 2, score: { ember: 2, glacier: 2 }, hammer: "glacier",
      thrown: { ember: 3, glacier: 3 }, turnTeam: "ember",
      stones, trail: frozen.trail, sweepers: frozen.stone,
      callout: "SWEEP! friction −45% · curl held to 18%",
      shotTitle: "Sweeping the draw",
      shotCall: "Light weight, brushes down: carry it past the guard, hold the line.",
      log: ["End 2 · Glacier guards the centre", "End 2 · Ember calls the draw"],
      camera: "full", steps: 26112, sweeping: true,
    };
  }
  if (name === "house") {
    // Counting the end: measurement lines to the button.
    const stones = [
      placed("ember", 18.72, 0.25, 0.8),
      placed("glacier", 19.55, -0.3, 1.7),
      placed("ember", 18.35, -0.72, 2.2),
      placed("glacier", 19.9, 0.85, 0.4),
      placed("ember", 20.25, -0.95, 1.2),
      placed("glacier", 17.7, 0.95, 2.6),
      placed("ember", 15.95, 0.15, 0.9),
    ];
    const ranked = scoreEnd(stones).ranked;
    return {
      end: 4, score: { ember: 5, glacier: 5 }, hammer: "ember",
      thrown: { ember: 6, glacier: 6 }, turnTeam: "ember",
      stones, trail: [], sweepers: null, measure: ranked,
      callout: `SHOT STONE: EMBER ${ranked[0].dist.toFixed(2)}m from the button`,
      shotTitle: "Counting the house",
      shotCall: "Ember sits shot and second: that is two, and the match.",
      log: ["End 4 · last stone draws to the 4-foot", "Measuring…"],
      camera: "house", steps: 61920,
    };
  }
  // settlement: end 3 counted, Ember +2, hammer passes.
  const stones = [
    placed("ember", 18.78, 0.18, 0.9),
    placed("ember", 19.3, -0.42, 1.5),
    placed("glacier", 19.62, 0.55, 2.0),
    placed("glacier", 18.3, -0.9, 0.3),
    placed("ember", 15.95, 0.2, 1.1),
    placed("glacier", 20.3, -0.6, 2.4),
  ];
  const result = scoreEnd(stones);
  return {
    end: 3, score: { ember: 6, glacier: 3 }, hammer: "glacier",
    thrown: { ember: 6, glacier: 6 }, turnTeam: "glacier",
    stones, trail: [], sweepers: null, measure: result.ranked,
    callout: null,
    shotTitle: "End 3 settled",
    shotCall: "Two counting stones, measured to the centimetre.",
    log: LOG_TAIL, camera: "full", steps: 45840,
    settlement: {
      title: "End 3 — Ember +2",
      line: "Ember's last stone curled behind the guard and sat second. Glacier's best is third, so both Ember stones count.",
      ranked: result.ranked,
      hammerLine: "Score: Ember 6 — 3 Glacier · Hammer passes to Glacier for end 4.",
    },
  };
}

export const SHOT_NAMES = ["cover", "sweep", "house", "settlement"];
export { SHEET };
