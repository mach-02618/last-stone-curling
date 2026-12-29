// Deterministic randomness and hashing: the whole match is reproducible from
// its seed plus the throw log, so a replay can be verified by hash alone.

export function hashString(text) {
  // FNV-1a, 32-bit. Stable across browsers and Node.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function hashHex(text) {
  return hashString(text).toString(16).padStart(8, "0");
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngFrom(seed, stream) {
  return mulberry32(hashString(`${seed}:${stream}`));
}
