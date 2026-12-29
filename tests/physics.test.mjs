// Physics self-test: determinism, curl, sweeping, collisions, scoring,
// hog-line removal, AI legality and replay-hash reproducibility.
// Run: node tests/physics.test.mjs
import assert from "node:assert/strict";
import { SHEET, makeStone, scoreEnd, sheetFingerprint, simulateThrow } from "../game/src/physics.js";
import { chooseShot } from "../game/src/ai.js";
import { hashHex, rngFrom } from "../game/src/rng.js";

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}

const draw = { team: "ember", angle: 0.012, weight: 50, spin: 0.8 };

check("same throw, same settle point (deterministic)", () => {
  const a = simulateThrow([], draw);
  const b = simulateThrow([], draw);
  assert.equal(sheetFingerprint(a.stones), sheetFingerprint(b.stones));
  assert.equal(a.steps, b.steps);
});

check("draw weight reaches the house", () => {
  const r = simulateThrow([], { team: "ember", angle: -0.02, weight: 50, spin: 0.8 });
  const dist = Math.hypot(r.delivered.x - SHEET.houseX, r.delivered.y);
  assert.ok(dist < 1.6, `stopped ${dist.toFixed(2)}m from button`);
  assert.equal(r.delivered.out, false);
});

check("turn curls the stone toward its rotation, late", () => {
  const right = simulateThrow([], { team: "ember", angle: 0, weight: 50, spin: 0.9 });
  const left = simulateThrow([], { team: "ember", angle: 0, weight: 50, spin: -0.9 });
  const straight = simulateThrow([], { team: "ember", angle: 0, weight: 50, spin: 0 });
  assert.ok(right.delivered.y > 0.45, `in-turn y=${right.delivered.y.toFixed(2)}`);
  assert.ok(left.delivered.y < -0.45, `out-turn y=${left.delivered.y.toFixed(2)}`);
  assert.ok(Math.abs(straight.delivered.y) < 0.02);
});

check("sweeping carries a light draw farther and holds its line", () => {
  const light = { team: "ember", angle: 0, weight: 44, spin: 0.9 };
  const plain = simulateThrow([], light);
  const swept = simulateThrow([], { ...light, sweepUntil: 99 });
  assert.ok(swept.delivered.x > plain.delivered.x + 1.2,
    `swept ${swept.delivered.x.toFixed(2)} vs plain ${plain.delivered.x.toFixed(2)}`);
  assert.ok(Math.abs(swept.delivered.y) < Math.abs(plain.delivered.y));
});

check("takeout removes the shot stone and stays in play", () => {
  const target = makeStone("glacier", SHEET.houseX, 0);
  const r = simulateThrow([target], { team: "ember", angle: 0, weight: 86, spin: 0.1 });
  const struck = r.stones.find((s) => s.team === "glacier");
  assert.ok(struck.out || Math.hypot(struck.x - SHEET.houseX, struck.y) > SHEET.houseR,
    "target still counting");
  assert.equal(r.touched, true);
});

check("short stone that hits nothing is removed at the hog line", () => {
  const r = simulateThrow([], { team: "ember", angle: 0, weight: 18, spin: 0 });
  assert.equal(r.delivered.out, true);
});

check("house scoring counts only stones beating the opponent's best", () => {
  const stones = [
    makeStone("ember", SHEET.houseX - 0.3, 0.1),
    makeStone("ember", SHEET.houseX + 0.5, -0.2),
    makeStone("glacier", SHEET.houseX + 0.9, 0.3),
    makeStone("ember", SHEET.houseX - 1.4, 0.9),
    makeStone("glacier", 15.9, 0), // guard: not in the house
  ];
  const scored = scoreEnd(stones);
  assert.equal(scored.team, "ember");
  assert.equal(scored.points, 2);
  assert.equal(scoreEnd([makeStone("ember", 15.9, 0)]).team, null);
});

check("AI picks a legal, in-range shot from an empty sheet and a crowded house", () => {
  for (const stones of [[], [
    makeStone("ember", SHEET.houseX - 0.2, 0.1),
    makeStone("glacier", 15.95, 0),
  ]]) {
    const shot = chooseShot(stones, "glacier", rngFrom(7, "test"), { skill: 0.7 });
    assert.ok(shot.weight >= 5 && shot.weight <= 100);
    assert.ok(Math.abs(shot.angle) < 0.12);
    assert.ok(["draw", "guard", "takeout", "hit-and-roll"].includes(shot.kind));
  }
});

check("replay: seed + throw log reproduces the sheet and its hash", () => {
  const seed = 20261229;
  const playMatch = () => {
    let stones = [];
    const log = [];
    for (let i = 0; i < 12; i++) {
      const team = i % 2 === 0 ? "glacier" : "ember";
      const shot = chooseShot(stones, team, rngFrom(seed, `ai-${i}`), { skill: 0.8 });
      log.push(`${team[0]}${shot.angle.toFixed(4)},${shot.weight.toFixed(1)},${shot.spin}`);
      stones = simulateThrow(stones, shot).stones;
    }
    return hashHex(`${seed}:${log.join("|")}:${sheetFingerprint(stones)}`);
  };
  assert.equal(playMatch(), playMatch());
});

console.log(`\n${passed}/9 physics checks passed`);
