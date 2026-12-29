// Last Stone Steals the House — match flow, input and the attract demo.
// You skip Ember against the Glacier AI: aim, weight, turn, deliver, then
// sweep your own stone home. Opens in a demo match; any key takes over.

import { SHEET, anyMoving, applyOutOfPlay, makeStone, scoreEnd, sheetFingerprint, simulateThrow, speedOf, stepPhysics, weightLabel, weightToSpeed } from "./physics.js";
import { SHOT_CALLS, chooseShot } from "./ai.js";
import { drawScene, toWorld, TEAM_STYLE } from "./render.js";
import { hashHex, rngFrom } from "./rng.js";
import { buildShot, SHOT_NAMES } from "./shots.js";
import * as sfx from "./audio.js";

const ENDS = 4;
const STONES_PER_END = 6;
const PLAYER = "ember";
const DT = 1 / 240;

const $ = (id) => document.getElementById(id);
const canvas = $("rink");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);

const match = {
  seed: Number(params.get("seed")) || 20261229,
  end: 1,
  score: { ember: 0, glacier: 0 },
  hammer: PLAYER,
  throwLog: [],
  steps: 0,
  demo: false,
};

const state = {
  stones: [],
  thrown: { ember: 0, glacier: 0 },
  turnTeam: "glacier",
  phase: "aim", // aim | slide | between | endScore | matchEnd | shot
  aim: { angle: 0.012, weight: 50, spin: 0.8 },
  delivered: null,
  deliveredTouched: false,
  sweeping: false,
  sweepSeconds: 0,
  aiSweepUntil: -1,
  slideTime: 0,
  trail: [],
  particles: [],
  callout: null,
  calloutUntil: 0,
  camera: "full",
  measure: null,
  paused: false,
  preview: null,
  previewDirty: true,
  log: [],
  aiTimer: 0,
  betweenTimer: 0,
  dragStart: null,
};

let cam = null;
let lastFrame = performance.now();
let accumulator = 0;
let swishTimer = 0;

function other(team) { return team === "ember" ? "glacier" : "ember"; }
function teamName(team) { return TEAM_STYLE[team].name; }
function isHumanTurn() { return !match.demo && state.turnTeam === PLAYER; }

function logLine(text) {
  state.log.unshift(text);
  state.log = state.log.slice(0, 7);
  $("log").innerHTML = state.log.map((l) => `<li>${l}</li>`).join("");
}

function callout(text, seconds = 2.4) {
  state.callout = text;
  state.calloutUntil = performance.now() / 1000 + seconds;
}

function replayHash() {
  const logText = match.throwLog
    .map((t) => `${t.end}${t.team[0]}${t.angle.toFixed(4)},${t.weight.toFixed(1)},${t.spin},${t.sweep.toFixed(2)}`)
    .join("|");
  return hashHex(`${match.seed}:${logText}:${sheetFingerprint(state.stones)}`);
}

function pips(team) {
  let html = "";
  for (let i = 0; i < STONES_PER_END; i++) {
    html += `<span class="${i < state.thrown[team] ? "used" : ""}">●</span>`;
  }
  return html;
}

function updateHud() {
  $("score-ember").textContent = match.score.ember;
  $("score-glacier").textContent = match.score.glacier;
  $("hammer-ember").className = `hammer${match.hammer === "ember" ? " on" : ""}`;
  $("hammer-glacier").className = `hammer${match.hammer === "glacier" ? " on" : ""}`;
  $("pips-ember").innerHTML = pips("ember");
  $("pips-glacier").innerHTML = pips("glacier");
  $("end-label").textContent = `END ${match.end} / ${ENDS}`;
  const lastStone = state.thrown[state.turnTeam] === STONES_PER_END - 1;
  $("turn-label").textContent = state.phase === "matchEnd"
    ? "Match settled"
    : `${teamName(state.turnTeam)} to throw${lastStone ? " · LAST STONE" : ""}`;
  $("badge-seed").textContent = match.seed;
  $("badge-hash").textContent = replayHash();
  $("badge-steps").textContent = match.steps.toLocaleString("en-US");
  $("weight").value = state.aim.weight;
  $("weight-value").textContent = Math.round(state.aim.weight);
  $("weight-label").textContent = weightLabel(state.aim.weight);
  $("spin").value = state.aim.spin;
  $("spin-value").textContent = state.aim.spin > 0.15 ? "in-turn ▶"
    : state.aim.spin < -0.15 ? "◀ out-turn" : "no turn";
  const aimY = Math.tan(state.aim.angle) * (SHEET.houseX - SHEET.hackX);
  $("aim-value").textContent = Math.abs(aimY) < 0.18 ? "button"
    : `${Math.abs(aimY).toFixed(1)}m ${aimY > 0 ? "below" : "above"} centre`;
  const humanAim = isHumanTurn() && state.phase === "aim";
  $("deliver").disabled = !humanAim;
  $("sweep").disabled = !(state.phase === "slide" && isHumanTurn());
  $("sweep").className = state.sweeping && isHumanTurn() ? "active" : "";
  $("demo-banner").hidden = !match.demo;
}

function setShotPanel(title, call) {
  $("shot-title").textContent = title;
  $("shot-call").textContent = call;
}

function refreshPreview() {
  if (state.phase !== "aim" || !isHumanTurn()) {
    state.preview = null;
    $("stop-value").textContent = "—";
    return;
  }
  const result = simulateThrow(state.stones, { team: PLAYER, ...state.aim }, { recordPath: true });
  state.preview = result;
  const d = result.delivered;
  const dist = Math.hypot(d.x - SHEET.houseX, d.y);
  $("stop-value").textContent = d.out ? "out of play"
    : dist <= SHEET.houseR ? `${dist.toFixed(2)}m from button` : `stops at ${d.x.toFixed(1)}m`;
}

function startEnd() {
  state.stones = [];
  state.thrown = { ember: 0, glacier: 0 };
  state.turnTeam = other(match.hammer); // hammer throws last
  state.phase = "aim";
  state.measure = null;
  state.trail = [];
  $("settlement").hidden = true;
  beginTurn();
}

function beginTurn() {
  state.phase = "aim";
  state.delivered = null;
  state.sweeping = false;
  state.previewDirty = true;
  const lastStone = state.thrown[state.turnTeam] === STONES_PER_END - 1;
  if (match.demo) {
    setShotPanel(`Demo · ${teamName(state.turnTeam)}`, "Two skips trading guards, draws and takeouts. Press any key to play.");
    state.aiTimer = 0.55;
  } else if (isHumanTurn()) {
    setShotPanel(lastStone ? "Last stone — yours" : "Your shot",
      lastStone && match.hammer === PLAYER
        ? "Hammer in hand: draw for two, or take out and sit shot."
        : "Aim with the mouse, set weight and turn, then deliver — and sweep it home.");
  } else {
    setShotPanel("Glacier to throw", "The Glacier skip is reading the house…");
    state.aiTimer = 1.0;
  }
  updateHud();
}

function deliver(shot) {
  const stone = makeStone(shot.team, SHEET.hackX, 0);
  const speed = weightToSpeed(shot.weight);
  stone.vx = Math.cos(shot.angle) * speed;
  stone.vy = Math.sin(shot.angle) * speed;
  stone.spin = shot.spin;
  stone.delivered = true;
  state.stones.push(stone);
  state.delivered = stone;
  state.deliveredTouched = false;
  state.thrown[shot.team]++;
  state.phase = "slide";
  state.slideTime = 0;
  state.sweepSeconds = 0;
  state.aiSweepUntil = shot.sweepUntil ?? -1;
  state.trail = [{ x: stone.x, y: stone.y }];
  state.preview = null;
  match.throwLog.push({
    end: match.end, team: shot.team, angle: shot.angle,
    weight: shot.weight, spin: shot.spin, sweep: 0,
  });
  sfx.releaseWhoosh();
  sfx.startSlide();
  updateHud();
}

function aiThrow() {
  const rng = rngFrom(match.seed, `ai-${match.throwLog.length}`);
  const throwsLeft = STONES_PER_END - state.thrown[state.turnTeam] - 1;
  const shot = chooseShot(state.stones, state.turnTeam, rng, {
    skill: match.demo ? 0.86 : 0.7,
    throwsLeft,
  });
  setShotPanel(`${teamName(state.turnTeam)} · ${SHOT_CALLS[shot.kind]}`,
    shot.kind === "takeout" ? "Firm weight, brushes ready to hold the line."
      : shot.kind === "guard" ? "A guard to hide behind."
        : "Draw weight, curling in late.");
  logLine(`End ${match.end} · ${teamName(state.turnTeam)}: ${SHOT_CALLS[shot.kind]}`);
  deliver(shot);
}

function settleThrow() {
  sfx.stopSlide();
  const before = state.stones.filter((s) => !s.out).length;
  applyOutOfPlay(state.stones, state.deliveredTouched);
  const removed = before - state.stones.filter((s) => !s.out).length;
  if (state.delivered) state.delivered.delivered = false;
  const entry = match.throwLog[match.throwLog.length - 1];
  if (entry) entry.sweep = state.sweepSeconds;
  const scored = scoreEnd(state.stones);
  if (removed > 0) logLine(`End ${match.end} · ${removed} stone${removed > 1 ? "s" : ""} out of play`);
  if (scored.team) {
    logLine(`End ${match.end} · ${teamName(scored.team)} sitting ${scored.points}`);
  }
  state.sweeping = false;
  const endDone = state.thrown.ember >= STONES_PER_END && state.thrown.glacier >= STONES_PER_END;
  if (endDone) {
    settleEnd(scored);
  } else {
    state.turnTeam = other(state.turnTeam);
    state.phase = "between";
    state.betweenTimer = 0.65;
  }
  updateHud();
}

function settleEnd(scored) {
  state.phase = "endScore";
  state.measure = scored.ranked;
  let title, line, hammerLine;
  if (scored.team) {
    match.score[scored.team] += scored.points;
    const nextHammer = other(scored.team);
    title = `End ${match.end} — ${teamName(scored.team)} +${scored.points}`;
    line = scored.points >= 3
      ? "A crooked number: the house was stolen stone by stone."
      : `${teamName(scored.team)}'s closest stones count; the opponent's best is beaten.`;
    hammerLine = `Score: Ember ${match.score.ember} — ${match.score.glacier} Glacier · Hammer passes to ${teamName(nextHammer)}.`;
    match.hammer = nextHammer;
    sfx.chime(scored.team === PLAYER || match.demo);
  } else {
    title = `End ${match.end} — blank`;
    line = "No stone in the house. Nobody scores, and the hammer stays put.";
    hammerLine = `Score: Ember ${match.score.ember} — ${match.score.glacier} Glacier · ${teamName(match.hammer)} keeps the hammer.`;
  }
  logLine(title);
  $("settlement-title").textContent = match.end >= ENDS ? "Match settled" : title;
  $("settlement-line").textContent = match.end >= ENDS
    ? `${line} Final: Ember ${match.score.ember} — ${match.score.glacier} Glacier. ${
      match.score.ember === match.score.glacier ? "An honourable draw."
        : `${teamName(match.score.ember > match.score.glacier ? "ember" : "glacier")} takes the match.`}`
    : line;
  $("settlement-distances").innerHTML = scored.ranked.slice(0, 6)
    .map((e) => `<li>${teamName(e.stone.team)} — ${e.dist.toFixed(2)}m from the button</li>`)
    .join("") || "<li>No stones in the house</li>";
  $("settlement-hammer").textContent = hammerLine;
  $("settlement-next").textContent = match.end >= ENDS ? "Play again" : `End ${match.end + 1} →`;
  $("settlement").hidden = false;
  if (match.demo) state.betweenTimer = 3.4;
  updateHud();
}

function nextEndOrRestart() {
  $("settlement").hidden = true;
  if (match.end >= ENDS) {
    newMatch(match.seed);
  } else {
    match.end++;
    startEnd();
  }
}

function newMatch(seed) {
  match.seed = seed;
  match.end = 1;
  match.score = { ember: 0, glacier: 0 };
  match.hammer = PLAYER;
  match.throwLog = [];
  match.steps = 0;
  state.log = [];
  logLine(`Match on · seed ${seed} · Ember has the hammer`);
  startEnd();
}

function burst(x, y, color, count, spread = 0.9) {
  const rng = rngFrom(match.seed, `fx-${match.steps}-${x.toFixed(2)}`);
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x, y,
      vx: (rng() - 0.5) * spread, vy: (rng() - 0.5) * spread,
      r: 1.5 + rng() * 2.5, life: 0.9, color,
    });
  }
}

function stepGame(dt) {
  if (state.paused || state.phase === "shot") return;
  if (state.phase === "aim" && !isHumanTurn()) {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) aiThrow();
    return;
  }
  if (state.phase === "between") {
    state.betweenTimer -= dt;
    if (state.betweenTimer <= 0) beginTurn();
    return;
  }
  if (state.phase === "endScore" && match.demo) {
    state.betweenTimer -= dt;
    if (state.betweenTimer <= 0) nextEndOrRestart();
    return;
  }
  if (state.phase !== "slide") return;

  const speedFactor = match.demo ? 1.7 : 1.3;
  accumulator += dt * speedFactor;
  while (accumulator >= DT) {
    accumulator -= DT;
    state.slideTime += DT;
    const aiSweeping = !isHumanTurn() && state.slideTime < state.aiSweepUntil;
    const sweepingNow = state.sweeping || aiSweeping;
    if (sweepingNow) state.sweepSeconds += DT;
    const events = stepPhysics(state.stones, DT, sweepingNow);
    match.steps++;
    for (const e of events) {
      state.deliveredTouched = true;
      if (e.power > 0.35) {
        sfx.clack(e.power);
        burst(e.x, e.y, "rgba(255,255,255,0.9)", 10);
        if (e.power > 2.2) callout("TAKEOUT!", 1.4);
      }
    }
    if (state.delivered && match.steps % 10 === 0) {
      state.trail.push({ x: state.delivered.x, y: state.delivered.y });
      if (sweepingNow && speedOf(state.delivered) > 0.6) {
        burst(state.delivered.x + 0.5, state.delivered.y, "rgba(200,230,255,0.85)", 2, 0.5);
      }
    }
  }
  const deliveredSpeed = state.delivered ? speedOf(state.delivered) : 0;
  sfx.updateSlide(deliveredSpeed, state.sweeping);
  if (state.sweeping && deliveredSpeed > 0.8) {
    swishTimer -= dt;
    if (swishTimer <= 0) { sfx.swish(); swishTimer = 0.34; }
  }
  updateHud();
  if (!anyMoving(state.stones)) settleThrow();
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  stepGame(dt);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.previewDirty) {
    refreshPreview();
    state.previewDirty = false;
    updateHud();
  }
  const showCallout = state.callout && now / 1000 < state.calloutUntil ? state.callout : null;
  const sweepingNow = state.phase === "slide" && (state.sweeping
    || (!isHumanTurn() && state.slideTime < state.aiSweepUntil));
  cam = drawScene(ctx, canvas.width, canvas.height,
    { stones: state.stones, turnTeam: state.turnTeam },
    {
      camera: state.camera,
      trail: state.trail,
      preview: state.preview,
      measure: state.measure,
      callout: state.paused ? "PAUSED — P to resume" : showCallout,
      thrower: state.phase === "aim" ? state.turnTeam : null,
      sweepers: state.phase === "slide" && state.delivered && speedOf(state.delivered) > 0.35
        ? state.delivered : null,
      particles: state.particles,
      highlight: null,
    },
    now / 1000);
  void sweepingNow;
  requestAnimationFrame(frame);
}

// ---- screenshot presets ----
function applyShot(name) {
  const shot = buildShot(name);
  match.end = shot.end;
  match.score = { ...shot.score };
  match.hammer = shot.hammer;
  match.steps = shot.steps;
  match.demo = false;
  state.stones = shot.stones;
  state.thrown = { ...shot.thrown };
  state.turnTeam = shot.turnTeam;
  state.phase = "shot";
  state.trail = shot.trail;
  state.camera = shot.camera;
  state.measure = shot.measure || null;
  state.callout = shot.callout;
  state.log = [...shot.log];
  $("log").innerHTML = state.log.map((l) => `<li>${l}</li>`).join("");
  setShotPanel(shot.shotTitle, shot.shotCall);
  if (shot.settlement) {
    $("settlement-title").textContent = shot.settlement.title;
    $("settlement-line").textContent = shot.settlement.line;
    $("settlement-distances").innerHTML = shot.settlement.ranked.slice(0, 5)
      .map((e) => `<li>${teamName(e.stone.team)} — ${e.dist.toFixed(2)}m from the button</li>`)
      .join("");
    $("settlement-hammer").textContent = shot.settlement.hammerLine;
    $("settlement-next").textContent = "End 4 →";
    $("settlement").hidden = false;
  }
  updateHud();
  $("turn-label").textContent = name === "settlement" || name === "house"
    ? "Counting the house"
    : `${teamName(state.turnTeam)} to throw${shot.thrown[state.turnTeam] === 5 ? " · LAST STONE" : ""}`;
  drawScene(ctx, canvas.width, canvas.height,
    { stones: state.stones, turnTeam: state.turnTeam },
    {
      camera: state.camera, trail: state.trail, preview: null,
      measure: state.measure, callout: state.callout, thrower: null,
      sweepers: shot.sweepers, particles: [], highlight: null,
    },
    1.234);
}

// ---- input ----
function takeOverFromDemo() {
  if (!match.demo) return false;
  match.demo = false;
  newMatch(match.seed);
  callout("YOUR HAMMER — steal the house!", 2.2);
  return true;
}

canvas.addEventListener("mousemove", (e) => {
  if (!cam || !isHumanTurn() || state.phase !== "aim") return;
  const rect = canvas.getBoundingClientRect();
  const [wx, wy] = toWorld(cam, e.clientX - rect.left, e.clientY - rect.top);
  if (wx > SHEET.hackX + 1) {
    state.aim.angle = Math.max(-0.1, Math.min(0.1, Math.atan2(wy, wx - SHEET.hackX)));
    state.previewDirty = true;
  }
});
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (!isHumanTurn() || state.phase !== "aim") return;
  state.aim.weight = Math.max(5, Math.min(100, state.aim.weight + (e.deltaY < 0 ? 1.5 : -1.5)));
  state.previewDirty = true;
  updateHud();
}, { passive: false });
canvas.addEventListener("pointerdown", (e) => {
  if (takeOverFromDemo()) return;
  if (state.phase === "slide" && isHumanTurn()) state.sweeping = true;
  if (state.phase === "aim" && isHumanTurn()) state.dragStart = { x: e.clientX, y: e.clientY };
});
window.addEventListener("pointerup", (e) => {
  state.sweeping = false;
  if (state.dragStart && state.phase === "aim" && isHumanTurn()) {
    const pull = state.dragStart.x - e.clientX;
    if (pull > 45) {
      state.aim.weight = Math.max(5, Math.min(100, 30 + pull / 4.2));
      deliver({ team: PLAYER, ...state.aim });
    }
  }
  state.dragStart = null;
  updateHud();
});

$("weight").addEventListener("input", (e) => {
  state.aim.weight = Number(e.target.value);
  state.previewDirty = true;
  updateHud();
});
$("spin").addEventListener("input", (e) => {
  state.aim.spin = Number(e.target.value);
  state.previewDirty = true;
  updateHud();
});
$("deliver").addEventListener("click", () => {
  if (isHumanTurn() && state.phase === "aim") deliver({ team: PLAYER, ...state.aim });
});
$("sweep").addEventListener("pointerdown", () => { state.sweeping = true; updateHud(); });
$("sweep").addEventListener("pointerup", () => { state.sweeping = false; updateHud(); });
$("camera").addEventListener("click", toggleCamera);
$("pause").addEventListener("click", togglePause);
$("help-btn").addEventListener("click", () => { $("help").hidden = false; });
$("help-close").addEventListener("click", () => { $("help").hidden = true; });
$("mute").addEventListener("click", toggleMute);
$("restart").addEventListener("click", () => { match.demo = false; newMatch(match.seed); });
$("new-seed").addEventListener("click", () => {
  match.demo = false;
  newMatch(Math.floor(100000 + Math.random() * 899999));
});
$("settlement-next").addEventListener("click", nextEndOrRestart);

function toggleCamera() {
  state.camera = state.camera === "full" ? "house" : "full";
}
function togglePause() {
  state.paused = !state.paused;
  $("pause").textContent = state.paused ? "Resume (P)" : "Pause (P)";
}
function toggleMute() {
  sfx.setMuted(!sfx.isMuted());
  $("mute").textContent = sfx.isMuted() ? "Sound off (M)" : "Sound on (M)";
}

window.addEventListener("keydown", (e) => {
  if (e.repeat && e.code !== "Space") {
    // held arrows keep adjusting below
  }
  if (match.demo && e.code !== "KeyM") { takeOverFromDemo(); return; }
  const aimStep = 0.0016;
  switch (e.code) {
    case "ArrowLeft": state.aim.angle -= aimStep; break;
    case "ArrowRight": state.aim.angle += aimStep; break;
    case "ArrowUp": state.aim.weight = Math.min(100, state.aim.weight + 1); break;
    case "ArrowDown": state.aim.weight = Math.max(5, state.aim.weight - 1); break;
    case "KeyQ": state.aim.spin = Math.max(-1, state.aim.spin - 0.2); break;
    case "KeyE": state.aim.spin = Math.min(1, state.aim.spin + 0.2); break;
    case "Space":
      e.preventDefault();
      if (state.phase === "aim" && isHumanTurn()) deliver({ team: PLAYER, ...state.aim });
      else if (state.phase === "slide" && isHumanTurn()) state.sweeping = true;
      break;
    case "Enter":
      if (state.phase === "aim" && isHumanTurn()) deliver({ team: PLAYER, ...state.aim });
      else if (state.phase === "endScore") nextEndOrRestart();
      break;
    case "KeyC": toggleCamera(); break;
    case "KeyP": togglePause(); break;
    case "KeyH": $("help").hidden = !$("help").hidden; break;
    case "KeyM": toggleMute(); break;
    case "KeyR": match.demo = false; newMatch(match.seed); break;
    default: return;
  }
  state.aim.angle = Math.max(-0.1, Math.min(0.1, state.aim.angle));
  state.previewDirty = true;
  updateHud();
});
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") { state.sweeping = false; updateHud(); }
});

// ---- boot ----
const shotName = params.get("shot");
if (shotName && SHOT_NAMES.includes(shotName)) {
  applyShot(shotName);
} else {
  match.demo = params.get("demo") !== "0";
  newMatch(match.seed);
  if (match.demo) callout("LAST STONE STEALS THE HOUSE", 3);
  requestAnimationFrame(frame);
}
