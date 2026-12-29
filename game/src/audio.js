// All sound is synthesised with WebAudio: sliding granite, stone clacks,
// brush swishes and a small crowd. No audio files, no network.

let ctx = null;
let slideNodes = null;
let muted = false;

export function setMuted(value) { muted = value; if (muted) stopSlide(); }
export function isMuted() { return muted; }

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function noiseBuffer(ac, seconds) {
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function startSlide() {
  if (muted || slideNodes) return;
  const ac = ensureCtx();
  if (!ac) return;
  const source = ac.createBufferSource();
  source.buffer = noiseBuffer(ac, 2);
  source.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  const gain = ac.createGain();
  gain.gain.value = 0.0;
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start();
  slideNodes = { source, filter, gain };
}

export function updateSlide(speed, sweeping) {
  if (!slideNodes || !ctx) return;
  const t = ctx.currentTime;
  slideNodes.gain.gain.setTargetAtTime(Math.min(0.16, speed * 0.022), t, 0.08);
  slideNodes.filter.frequency.setTargetAtTime(300 + speed * 90 + (sweeping ? 500 : 0), t, 0.08);
}

export function stopSlide() {
  if (!slideNodes || !ctx) return;
  const { source, gain } = slideNodes;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  setTimeout(() => { try { source.stop(); } catch { /* already stopped */ } }, 250);
  slideNodes = null;
}

export function clack(power) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1500 + Math.min(900, power * 160), t);
  osc.frequency.exponentialRampToValueAtTime(620, t + 0.07);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(Math.min(0.5, 0.12 + power * 0.09), t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.12);
}

export function swish() {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const source = ac.createBufferSource();
  source.buffer = noiseBuffer(ac, 0.22);
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(900, t);
  filter.frequency.linearRampToValueAtTime(2100, t + 0.18);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.14, t + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(t);
}

export function chime(good) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63, 261.63];
  notes.forEach((freq, i) => {
    const t = ac.currentTime + i * 0.13;
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.55);
  });
}

export function releaseWhoosh() {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const source = ac.createBufferSource();
  source.buffer = noiseBuffer(ac, 0.4);
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(500, t);
  filter.frequency.linearRampToValueAtTime(1600, t + 0.3);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.1, t + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(t);
}
