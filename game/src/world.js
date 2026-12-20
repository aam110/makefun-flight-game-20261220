// world.js — the contour country: seven valleys, thirty-six rings, fourteen
// thermals, twelve landmarks, and the heightfield they all sit on.
// Everything here is generated from fixed seeds, so the country is identical
// on every load and in every staged screenshot. No randomness at runtime:
// mulberry32 below is the only source of variation and it is seeded.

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

export const WORLD = { minX: -3400, maxX: 3400, minY: -3400, maxY: 3400 };

// The campaign: each valley is one engine-off run from a high release point
// to its own strip. Ring counts sum to 36 (5+5+5+6+5+5+5).
export const VALLEYS = [
  { name: 'Coppermere',      sub: 'the learning water',   start: [-2150, -2350], head: 38,  strip: [-760, -640],  stripHead: 42,  rings: 5, releaseAlt: 1420, tint: '#e8a15c' },
  { name: 'Siltwater',       sub: 'river of low sun',     start: [-760, -640],   head: 74,  strip: [980, 60],     stripHead: 78,  rings: 5, releaseAlt: 1380, tint: '#7fd4c9' },
  { name: 'The Anvil Steps', sub: 'terraces of iron',     start: [980, 60],      head: 8,   strip: [1240, 1780],  stripHead: 4,   rings: 5, releaseAlt: 1560, tint: '#d97b4f' },
  { name: 'Vesperine',       sub: 'the evening bell',     start: [1240, 1780],   head: 292, strip: [-620, 2360],  stripHead: 286, rings: 6, releaseAlt: 1640, tint: '#b79ce0' },
  { name: 'Kestrel Hollow',  sub: 'where birds argue',    start: [-620, 2360],   head: 196, strip: [-1980, 760],  stripHead: 202, rings: 5, releaseAlt: 1480, tint: '#8fd07a' },
  { name: 'Marrowgate',      sub: 'the mine that breathes', start: [-1980, 760], head: 168, strip: [-1620, -1420], stripHead: 168, rings: 5, releaseAlt: 1520, tint: '#e0c26a' },
  { name: 'Lastlight',       sub: 'one landing, no engine', start: [-1620, -1420], head: 92, strip: [1560, -1420], stripHead: 92,  rings: 5, releaseAlt: 1460, tint: '#f2d38a' },
];

const RING_NAMES = [
  'First Breath', 'Copper Gate', 'Heron’s Eye', 'Low Sun', 'Coppermere Final',
  'Silt Ribbon', 'Ferry Crossing', 'Amber Elbow', 'Widow’s Arch', 'Siltwater Final',
  'Anvil One', 'Terrace Leap', 'Iron Stair', 'Forge Smoke', 'Anvil Final',
  'Vesper Bell', 'Evening Star', 'Observatory Door', 'Purple Hour', 'Choir Loft', 'Vesperine Final',
  'Kestrel Stoop', 'Hollow Crown', 'Wind Farm Gate', 'Argument', 'Kestrel Final',
  'Marrow Mouth', 'Breathing Dark', 'Quarry of Bells', 'Lantern Shaft', 'Marrowgate Final',
  'Lastlight One', 'Radio Silence', 'Ember Run', 'The Long Glide', 'Dead-Stick Final',
];

// Fourteen named thermal columns. Lift is peak climb in m/s at the core.
export const THERMALS = [
  { name: 'Coppermere Chimney', x: -1620, y: -1680, r: 250, lift: 2.4 },
  { name: 'Lake Saffron Steam', x: -1080, y: -1080, r: 290, lift: 2.9 },
  { name: 'Ferry Thermal',      x: -180,  y: -420,  r: 220, lift: 2.1 },
  { name: 'Siltwater Plume',    x: 420,   y: -160,  r: 260, lift: 2.6 },
  { name: 'Anvil Forge',        x: 1120,  y: 640,   r: 240, lift: 3.1 },
  { name: 'Terrace Boiler',     x: 980,   y: 1240,  r: 210, lift: 2.2 },
  { name: 'Vesperine Bell',     x: 420,   y: 2080,  r: 280, lift: 3.4 },
  { name: 'Observatory Column', x: -240,  y: 2280,  r: 230, lift: 2.7 },
  { name: 'Kestrel Argument',   x: -1320, y: 1720,  r: 300, lift: 3.6 },
  { name: 'Wind Farm Lift',     x: -1760, y: 1180,  r: 220, lift: 2.3 },
  { name: 'Marrowgate Breath',  x: -1620, y: -180,  r: 260, lift: 3.0 },
  { name: 'Quarry Heat',        x: -1240, y: -760,  r: 200, lift: 1.9 },
  { name: 'Ember Run Column',   x: 180,   y: -1280, r: 270, lift: 2.8 },
  { name: 'Lastlight Lantern',  x: 1020,  y: -1360, r: 240, lift: 2.5 },
];

// Four wind-shear rotors: sink, buffet, and a shove sideways.
export const SHEARS = [
  { name: 'Anvil Rotor',    x: 1420,  y: 1080,  r: 300, sink: 2.6 },
  { name: 'Vesperine Curl', x: 760,   y: 2380,  r: 280, sink: 2.2 },
  { name: 'Marrow Downdraft', x: -2140, y: -60, r: 320, sink: 2.9 },
  { name: 'Ember Shear',    x: 640,   y: -1080, r: 260, sink: 2.4 },
];

// Twelve named landmarks the pilot navigates by.
export const LANDMARKS = [
  { name: 'Lake Saffron',            kind: 'lake',        x: -1250, y: -1250 },
  { name: 'Port Siltwater',          kind: 'village',     x: -420,  y: -560 },
  { name: 'Coppermere Dam',          kind: 'dam',         x: -880,  y: -1420 },
  { name: 'Anvil Castle',            kind: 'castle',      x: 1480,  y: 860 },
  { name: 'Vesperine Observatory',   kind: 'observatory', x: -60,   y: 2520 },
  { name: 'Kestrel Wind Farm',       kind: 'windfarm',    x: -1860, y: 1060 },
  { name: 'Marrowgate Mine',         kind: 'mine',        x: -2060, y: 420 },
  { name: 'Ironlace Bridge',         kind: 'bridge',      x: 240,   y: -300 },
  { name: 'Saint Brannock Monastery', kind: 'monastery',  x: -1560, y: 1980 },
  { name: 'Lastlight Radio Mast',    kind: 'mast',        x: 1320,  y: -1180 },
  { name: 'Quarry of Bells',         kind: 'quarry',      x: -1330, y: -700 },
  { name: 'Heron Marsh',             kind: 'marsh',       x: -1900, y: -1900 },
];

// Five bird flocks; each circles a strong thermal, the oldest vario there is.
export const FLOCKS = [
  { name: 'Coppermere herons', thermal: 1, birds: 7 },
  { name: 'Anvil swifts',      thermal: 4, birds: 9 },
  { name: 'Vesperine rooks',   thermal: 6, birds: 8 },
  { name: 'Kestrel parliament', thermal: 8, birds: 11 },
  { name: 'Lastlight swallows', thermal: 12, birds: 6 },
];

export const GADGETS = [
  { name: 'Water ballast', key: 'B', count: 3, note: 'dump = lighter climb' },
  { name: 'Thermal flare', key: 'F', count: 2, note: 'marks a column gold' },
  { name: 'Singing variometer', key: 'M', count: 1, note: 'beeps with lift' },
  { name: 'Radio beacon', key: '—', count: 1, note: 'always points home' },
  { name: 'Spoiler brakes', key: 'SPC', count: 1, note: 'steepens the glide' },
];

// --- heightfield -----------------------------------------------------------
// Smooth analytic hills: two ridge systems crossing at dusk angles, a broad
// bowl, and flattened pads under every strip so landings are fair.
const PEAKS = [
  [-2600, 2400, 640, 1500], [2600, 2600, 720, 1600], [2800, -2400, 600, 1500],
  [-2800, -2600, 560, 1400], [200, 3000, 680, 1300], [3000, 200, 640, 1300],
  [-3000, 300, 600, 1300], [600, -3000, 580, 1400], [1900, 1500, 520, 900],
  [-1900, -300, 500, 900], [-400, 1400, 440, 850], [900, -1900, 460, 900],
];

function rawHeight(x, y) {
  let h = 120
    + 150 * Math.sin(x * 0.00082 + 1.7) * Math.cos(y * 0.00071 - 0.6)
    + 95 * Math.sin((x + y) * 0.00135 + 0.4)
    + 55 * Math.cos((x - y * 1.4) * 0.0021);
  for (const [px, py, amp, spread] of PEAKS) {
    const dx = x - px, dy = y - py;
    h += amp * Math.exp(-(dx * dx + dy * dy) / (spread * spread));
  }
  return h;
}

const STRIP_PADS = VALLEYS.map((v) => ({
  x: v.strip[0], y: v.strip[1], h: Math.round(rawHeight(v.strip[0], v.strip[1])),
}));

export function terrainHeight(x, y) {
  const h = rawHeight(x, y);
  // Only the nearest strip pad flattens the ground; pads of neighbouring
  // valleys must not fight over the same hillside.
  let nearest = null;
  let nearestD = Infinity;
  for (const pad of STRIP_PADS) {
    const d = Math.hypot(x - pad.x, y - pad.y);
    if (d < nearestD) { nearestD = d; nearest = pad; }
  }
  if (nearest && nearestD < 620) {
    const t = Math.max(0, (nearestD - 260) / 360);
    const blend = t * t * (3 - 2 * t);
    return nearest.h * (1 - blend) + h * blend;
  }
  return h;
}

export function stripHeight(valleyIndex) {
  return STRIP_PADS[valleyIndex].h;
}

// --- rings -----------------------------------------------------------------
// Rings for a valley are threaded along the release-to-strip line with a
// seeded lateral weave, sinking gently so a clean line is glideable and a
// sloppy one needs a thermal.
export function buildRings() {
  const rings = [];
  let nameIndex = 0;
  VALLEYS.forEach((valley, vi) => {
    const rng = mulberry32(4100 + vi * 131);
    const [sx, sy] = valley.start;
    const [ex, ey] = valley.strip;
    const dx = ex - sx, dy = ey - sy;
    const len = Math.hypot(dx, dy);
    const px = -dy / len, py = dx / len;
    for (let i = 0; i < valley.rings; i++) {
      const t = (i + 1) / (valley.rings + 0.55);
      const weave = Math.sin(t * Math.PI * 1.6 + vi) * 300 + (rng() - 0.5) * 160;
      const x = sx + dx * t + px * weave;
      const y = sy + dy * t + py * weave;
      const ground = terrainHeight(x, y);
      const alt = Math.max(ground + 210, valley.releaseAlt - t * (valley.releaseAlt - STRIP_PADS[vi].h - 130));
      rings.push({
        name: RING_NAMES[nameIndex++],
        valley: vi, index: i, x, y, alt, r: 46,
        head: Math.atan2(dx, dy), cleared: false,
      });
    }
  });
  return rings;
}

// --- scenery scatter (seeded once) -----------------------------------------
function scatter(seed, count, accept) {
  const rng = mulberry32(seed);
  const out = [];
  let guard = count * 30;
  while (out.length < count && guard-- > 0) {
    const x = WORLD.minX + rng() * (WORLD.maxX - WORLD.minX);
    const y = WORLD.minY + rng() * (WORLD.maxY - WORLD.minY);
    const h = terrainHeight(x, y);
    if (accept(x, y, h, rng)) out.push({ x, y, h, s: 0.7 + rng() * 0.9, tone: rng() });
  }
  return out;
}

export const FOREST = scatter(777, 1500, (x, y, h) => h > 90 && h < 430);
export const BOULDERS = scatter(778, 260, (x, y, h) => h > 330);
export const FIELD_DOTS = scatter(779, 700, (x, y, h) => h <= 300);

// Villages: three clusters of lit houses the pilot can steer by.
export const VILLAGES = [
  { name: 'Port Siltwater', x: -420, y: -560 },
  { name: 'Coppermere Town', x: -980, y: -860 },
  { name: 'Vesperine Village', x: 180, y: 2180 },
];
export const HOUSES = (() => {
  const rng = mulberry32(20261220);
  const houses = [];
  for (const v of VILLAGES) {
    for (let i = 0; i < 30; i++) {
      const a = rng() * Math.PI * 2;
      const d = 40 + rng() * 300;
      const x = v.x + Math.cos(a) * d;
      const y = v.y + Math.sin(a) * d * 0.8;
      houses.push({ x, y, h: terrainHeight(x, y), w: 16 + rng() * 22, rot: rng() * Math.PI, lit: rng() });
    }
  }
  return houses;
})();

// The Siltwater river: a seeded meander from the north-west peaks to the
// south-east marsh, drawn as a bright ribbon over the contours.
export const RIVER = (() => {
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    const x = -2900 + t * 5600 + Math.sin(t * 11.5) * 420;
    const y = 2500 - t * 5200 + Math.cos(t * 9.2) * 380;
    pts.push({ x, y, h: terrainHeight(x, y) + 3 });
  }
  return pts;
})();

// Roads joining the villages and strips, for the minimap and low passes.
export const ROADS = [
  [[-2150, -2350], [-1250, -1250], [-760, -640], [-420, -560], [240, -300], [980, 60]],
  [[980, 60], [1240, 900], [1240, 1780], [420, 2080], [-620, 2360]],
  [[-620, 2360], [-1560, 1980], [-1980, 760], [-1120, -980], [180, -1280], [1560, -1420]],
];

// Cloud deck: flat dusk puffs drifting slowly, seeded positions.
export const CLOUDS = (() => {
  const rng = mulberry32(555);
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: WORLD.minX + rng() * (WORLD.maxX - WORLD.minX),
      y: WORLD.minY + rng() * (WORLD.maxY - WORLD.minY),
      alt: 1650 + rng() * 650,
      r: 260 + rng() * 520,
      tone: rng(),
    });
  }
  return clouds;
})();

export function thermalLiftAt(x, y, alt) {
  let best = 0;
  let which = null;
  for (const th of THERMALS) {
    const d = Math.hypot(x - th.x, y - th.y);
    if (d < th.r) {
      const core = Math.cos((d / th.r) * Math.PI * 0.5);
      const ceiling = Math.max(0, 1 - Math.max(0, alt - 1900) / 700);
      const lift = th.lift * core * core * ceiling;
      if (lift > best) { best = lift; which = th; }
    }
  }
  return { lift: best, thermal: which };
}

export function shearAt(x, y) {
  for (const sh of SHEARS) {
    const d = Math.hypot(x - sh.x, y - sh.y);
    if (d < sh.r) return { shear: sh, strength: 1 - d / sh.r };
  }
  return { shear: null, strength: 0 };
}

export function nearestThermal(x, y) {
  let best = null;
  let bestD = Infinity;
  for (const th of THERMALS) {
    const d = Math.hypot(x - th.x, y - th.y);
    if (d < bestD) { bestD = d; best = th; }
  }
  return { thermal: best, dist: bestD };
}
