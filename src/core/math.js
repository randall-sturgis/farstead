export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const lerp = (a, b, t) => a + (b - a) * t;

/** Smooth 0→1 ramp as `value` travels from `from` to `to` (works in either direction). */
export function ramp(from, to, value) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** Small, fast seeded random generator. Returns a function giving numbers in [0, 1). */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distance from point (px,pz) to segment a→b, plus how far along the segment (0..1) the closest point is. */
export function pointToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lengthSq = abx * abx + abz * abz;
  const along = lengthSq > 0 ? clamp(((px - ax) * abx + (pz - az) * abz) / lengthSq) : 0;
  const dx = px - (ax + abx * along);
  const dz = pz - (az + abz * along);
  return { distance: Math.sqrt(dx * dx + dz * dz), along };
}

/** Linear interpolation through a table of [x, y] pairs sorted by x. */
export function sampleTable(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1];
      const [x1, y1] = table[i];
      return lerp(y0, y1, (x - x0) / (x1 - x0));
    }
  }
  return table[table.length - 1][1];
}

/** Shortest signed difference between two angles in radians. */
export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const pick = (list, random = Math.random) => list[Math.floor(random() * list.length)];
