// Draws a still picture of an Orrery system on a 2D canvas.
// Everything here is shared by all systems; what differs between them is in systems.js.
const W = 600, H = 1000, TAU = Math.PI * 2;
const { sin, cos, sqrt, max, min, floor, hypot, abs, exp } = Math;

// One scale for everything. Sizes are in world units and never adjusted for zoom.
const ROCK_SCALE = 1.35;
const MAX_ROCK = 22 * ROCK_SCALE * 1.12;       // largest possible rock radius, bumps included
const ROOM = 2 * MAX_ROCK + 14;                // minimum distance between neighbouring orbits
const SLOT_ROOM = ROOM * 1.06;                 // minimum distance between slots on one orbit
const SYSTEM_SIZE = 1000;                      // rocks in a full system

const ROCK_COLOURS = ['#8a6a50', '#b58a55', '#7b8260', '#c0a47e', '#736a5f', '#979d74', '#9c6142', '#d0bf9e'];
const SHADOW = '#0d0c10';

// ---------- helpers
const random = seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const smooth = (x, a, b) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const toHex = c => '#' + c.map(v => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mix = (a, b, t) => toHex(blend(toRgb(a), toRgb(b), t));
const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
const noise = (x, y, s) => {
  const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v - .5;
};
const layered = (x, y, s, octaves) => {
  let a = 1, t = 0;
  for (let i = 0; i < octaves; i++) { t += a * noise(x, y, s + i); a *= .5; x *= 2.1; y *= 2.1; }
  return t;
};
const angleBetween = (a, b) => abs(((a - b + Math.PI) % TAU + TAU) % TAU - Math.PI);
const newCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

const disc = (g, x, y, r, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const glow = (g, x, y, r, stops, alpha = 1) => {
  const d = g.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([o, c]) => d.addColorStop(o, c));
  g.save(); g.globalAlpha = alpha; g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
};

// ---------- layout: orbits and slots
// An orbit is an ellipse with the sun at one focus.
const radiusAt = (o, t) => o.a * (1 - o.e * o.e) / (1 + o.e * cos(t - o.turn));
const pointAt = (o, t) => { const r = radiusAt(o, t); return [cos(t) * r, sin(t) * r, o.lean * r * cos(t - o.leanTo)]; };

// Grows each orbit until it keeps its distance from the previous one all the way round.
function makeOrbits({ first, groups, orbitSeed }) {
  const R = random(orbitSeed), out = [];
  groups.forEach(({ orbits, stretch, turn, gap, lean }, group) => {
    for (let i = 0; i < orbits; i++) {
      const prev = out[out.length - 1], loose = group < 2;
      const o = { a: prev ? prev.a : first, e: stretch + (R() - .5) * (loose ? .07 : .04), turn: turn + (R() - .5) * (loose ? .35 : .2), lean, leanTo: turn, group };
      const room = i ? ROOM + R() ** 2 * 62 : gap;
      if (prev) for (;;) {
        let closest = Infinity;
        for (let k = 0; k < 72; k++) { const t = k / 72 * TAU; closest = min(closest, radiusAt(o, t) - radiusAt(prev, t)); }
        if (closest >= room) break;
        o.a += 2;
      }
      out.push(o);
    }
  });
  return out;
}

// Stand-ins for hand-drawn rocks: a radius for every angle.
function sampleOutline(R) {
  const p = R() * TAU, q = R() * TAU, s = R() * TAU, kind = R();
  const wobble = a => 1 + .07 * sin(2 * a + p) + .06 * sin(3 * a + q) + .035 * sin(5 * a + s) + .018 * sin(9 * a + p);
  if (kind < .4) return a => .92 * wobble(a);
  if (kind < .62) { const b = .6 + R() * .18; return a => wobble(a) * b / sqrt((b * cos(a)) ** 2 + sin(a) ** 2) * 1.02; }
  if (kind < .88) {
    const n = 6 + floor(R() * 3), sides = Array.from({ length: n }, (_, i) => [i / n * TAU + (R() - .5) * .5, .74 + R() * .24]);
    return a => { let m = 1.15; for (const [t, d] of sides) { const c = cos(a - t); if (c > .2) m = min(m, d / c); } return m * (1 + .02 * sin(7 * a + p)); };
  }
  return a => wobble(a) * (.72 + .3 * cos(a) ** 2 + .06 * cos(a));
}

// Distance along an orbit: a table of N steps, and the angle at which a distance is reached.
const STEPS = 720;
function measure(orbit) {
  const length = [0];
  for (let i = 1; i <= STEPS; i++) { const a = pointAt(orbit, (i - 1) / STEPS * TAU), b = pointAt(orbit, i / STEPS * TAU); length.push(length[i - 1] + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
  return length;
}
function angleAfter(length, u) {
  let low = 0, high = STEPS;
  while (high - low > 1) { const middle = (low + high) >> 1; if (length[middle] <= u) low = middle; else high = middle; }
  return (low + (u - length[low]) / (length[high] - length[low])) / STEPS * TAU;
}

// Places slots unevenly along one orbit: clusters, thin stretches, and (outside the first group) an arc that stays empty.
// Returns distances along the orbit, in the order they are passed.
function spreadPlaces(R, orbit) {
  const { length } = orbit, whole = length[STEPS], out = [];
  const p = R() * TAU, q = R() * TAU, k = 2 + floor(R() * 2), hole = R() * TAU, holeWidth = orbit.group ? .2 + R() * .45 : 0;
  const density = t => angleBetween(t, hole) < holeWidth ? 0 : max(.12, .85 + .75 * sin(k * t + p) + .45 * sin((k + 3) * t + q));
  const total = [0];
  for (let i = 1; i <= STEPS; i++) total.push(total[i - 1] + density(i / STEPS * TAU) * (length[i] - length[i - 1]));
  const count = floor(floor(whole / 118) * (.8 + R() * .3));
  const endOfHole = u => { let n = length.findIndex(l => l > u); while (n < STEPS && density(n / STEPS * TAU) === 0) n++; return length[n]; };
  let j = 0;
  for (let i = 0; i < count; i++) {
    const c = (i + .5 + (R() - .5) * .7) / count * total[STEPS];
    while (total[j + 1] < c) j++;
    let u = max(length[j] + (c - total[j]) / (total[j + 1] - total[j]) * (length[j + 1] - length[j]), i ? out.at(-1) + SLOT_ROOM : 0);
    if (u < whole && density(angleAfter(length, u)) === 0) u = endOfHole(u);
    if (u >= whole || whole - u + (out[0] ?? u) < SLOT_ROOM) break;
    out.push(u);
  }
  return out;
}

// The order in which the places of an orbit are taken: each rock goes where the orbit is emptiest,
// so that a half-filled orbit is balanced too.
function fillingOrder(places, whole) {
  const order = [0], apart = (a, b) => min(abs(a - b), whole - abs(a - b));
  while (order.length < places.length) {
    let best = -1, widest = 0;
    places.forEach((u, i) => { const room = min(...order.map(o => apart(u, places[o]))); if (room > widest + 1e-6) { widest = room; best = i; } });
    order.push(best);
  }
  return order;
}

function makeSlots({ slotSeed }, orbits) {
  const look = random(slotSeed);                 // only for the stand-in rocks, which are no part of the layout
  return orbits.flatMap((orbit, i) => {
    const R = random(slotSeed * 100 + i), places = spreadPlaces(R, orbit), lifts = places.map(() => (R() - .5) * 10);
    return fillingOrder(places, orbit.length[STEPS]).map(n => {
      const z = look();
      return { orbit, start: places[n], lift: lifts[n], size: z < .42 ? 4 + look() * 3 : z < .82 ? 8.5 + look() * 5 : 16 + look() * 6, spin: look() * TAU, outline: sampleOutline(look), colour: floor(look() * 8) };
    });
  });
}

// Where a slot is at a time in seconds. Every rock on an orbit moves at the same constant speed, against the clock.
const roundTime = (system, orbit) => 60 * orbit.a / system.orbits[0].a;
function angleAt(system, { orbit, start }, time = 0) {
  const whole = orbit.length[STEPS], turns = time / roundTime(system, orbit), u = start / whole - turns;
  return angleAfter(orbit.length, (u - floor(u)) * whole);
}

function buildSystem(system) {
  if (!system.orbits) { system.orbits = makeOrbits(system); system.orbits.forEach(o => { o.length = measure(o); }); system.slots = makeSlots(system, system.orbits).slice(0, SYSTEM_SIZE); }
  return system;
}

// The smallest gap left between two rocks of the maximum size, wherever they are on their orbits. Must not be negative.
function smallestGap(system) {
  const { orbits, slots } = buildSystem(system), used = orbits.slice(0, usedOrbits(system, SYSTEM_SIZE)), around = used.map(o => Array.from({ length: 360 }, (_, i) => pointAt(o, i / 360 * TAU)));
  let gap = Infinity;
  const check = (a, b) => { gap = min(gap, hypot(a[0] - b[0], a[1] - b[1]) - 2 * MAX_ROCK); };
  for (let i = 1; i < used.length; i++) for (const a of around[i - 1]) for (const b of around[i]) check(a, b);
  for (const orbit of used) {
    const mine = slots.filter(s => s.orbit === orbit).sort((a, b) => a.start - b.start);
    for (let time = 0; time < roundTime(system, orbit); time += roundTime(system, orbit) / 90) { const P = mine.map(s => pointAt(orbit, angleAt(system, s, time))); P.forEach((p, i) => { if (P.length > 1) check(p, P[(i + 1) % P.length]); }); }
  }
  return gap;
}

// ---------- camera
// tilt: 0 is level with the orbits, PI/2 is top-down. zoom: pixels per world unit.
// bend: how far a black hole pulls the light passing it, in world units. 0 everywhere else.
const camera = options => ({ x: 300, y: 490, distance: 5200, roll: -.5, tilt: .66, zoom: 1, bend: 0, ...options });
function project(v, X, Y, Z = 0) {
  const y = Y * sin(v.tilt) - Z * cos(v.tilt), z = Y * cos(v.tilt) + Z * sin(v.tilt), scale = v.distance / (v.distance - z) * v.zoom;
  const x = X * scale, q = y * scale, c = cos(v.roll), s = sin(v.roll), p = { x: v.x + x * c - q * s, y: v.y + x * s + q * c, z, scale };
  return v.bend && z < 0 ? bendPoint(v, p, X, Y) : p;
}

// Things behind a black hole are seen pushed outwards: most directly behind it, not at all beside it.
function bendPoint(v, p, X, Y) {
  const dx = p.x - v.x, dy = p.y - v.y, d = hypot(dx, dy) || 1e-6, pull = v.bend * 1.05 * v.zoom * clamp(-p.z / (hypot(X, Y) * cos(v.tilt) + 1e-6));
  const k = (d + sqrt(d * d + 4 * pull * pull)) / 2 / d;
  return { ...p, x: v.x + dx * k, y: v.y + dy * k };
}

// ---------- background
function drawSpace(g, v, { background, nebula, shell }) {
  g.fillStyle = background; g.fillRect(0, 0, W, H);
  const { seed, colours, angle, width, strength } = nebula;
  const band = (x, y) => { const u = (x - 300) / 600, w = (y - 500) / 600; return exp(-(((u * cos(angle) + w * sin(angle)) / width) ** 2)); };
  const w = W / 2, h = H / 2, c = newCanvas(w, h), q = c.getContext('2d'), im = q.createImageData(w, h), C = colours.map(toRgb), S = shell?.colours.map(toRgb);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x / 92, Y = y / 92, a = layered(X, Y, seed, 3), b = layered(X + 3, Y + 9, seed + 20, 3), o = (y * w + x) * 4;
    const cloud = smooth(layered(X + a * 1.3, Y + b * 1.3, seed + 40, 4), -.35, .75) * (.25 + .75 * band(x * 2, y * 2)), t = smooth(b, -.5, .5);
    let colour = t < .5 ? blend(C[0], C[1], t * 2) : blend(C[1], C[2], t * 2 - 1), alpha = cloud * strength;
    if (shell) {                                             // a glowing bubble around the whole system
      const d = hypot(x * 2 - v.x, y * 2 - v.y) / v.zoom / shell.radius + a * .07, rim = exp(-(((d - 1) / (d < 1 ? .2 : .07)) ** 2)) * (.55 + b * .9);
      const s = clamp(rim * shell.strength); colour = blend(colour, blend(S[0], S[1], smooth(d, .8, 1.06)), s / (s + alpha + .001)); alpha = max(alpha, s);
    }
    for (let i = 0; i < 3; i++) im.data[o + i] = colour[i] * 255;
    im.data[o + 3] = clamp(alpha + (hash(x, y, 5) - .5) * .012) * 255;
  }
  q.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H);
  const R = random(seed + 100);
  for (let i = 0; i < 1150; i++) {
    const x = R() * W, y = R() * H;
    if (R() > .4 + .6 * band(x, y)) continue;
    const b = R(); g.globalAlpha = .2 + b ** 3 * .6; disc(g, x, y, .55 + b ** 7 * 1.2, '#ffffff');
  }
  g.globalAlpha = 1;
}

// Redraws the stars and the nebula as seen through the bent space around a black hole.
function bendBackground(g, v) {
  const ratio = g.canvas.width / W, w = g.canvas.width, h = g.canvas.height, e = v.bend * v.zoom * ratio, reach = e * 5, cx = v.x * ratio, cy = v.y * ratio;
  const x0 = max(0, floor(cx - reach)), y0 = max(0, floor(cy - reach)), x1 = min(w, Math.ceil(cx + reach)), y1 = min(h, Math.ceil(cy + reach));
  if (x1 <= x0 || y1 <= y0) return;
  const source = g.getImageData(0, 0, w, h).data, out = g.createImageData(x1 - x0, y1 - y0);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const dx = x - cx, dy = y - cy, d = hypot(dx, dy) || 1, k = 1 - (e * e) / (d * d) * smooth(reach - d, 0, reach * .35);
    const sx = clamp(cx + dx * k, 0, w - 1.01), sy = clamp(cy + dy * k, 0, h - 1.01), i = floor(sx), j = floor(sy), f = sx - i, q = sy - j, o = ((y - y0) * (x1 - x0) + x - x0) * 4, at = (j * w + i) * 4;
    for (let c = 0; c < 3; c++) out.data[o + c] = (source[at + c] * (1 - f) + source[at + 4 + c] * f) * (1 - q) + (source[at + w * 4 + c] * (1 - f) + source[at + w * 4 + 4 + c] * f) * q;
    out.data[o + 3] = 255;
  }
  g.putImageData(out, x0, y0);
}

// The plasma around a black hole: one sheet in the plane of the orbits, hottest at the centre, always beneath the rocks.
// Every rock feeds it, so it starts at nothing and reaches its full size and brightness with the last one.
const HEAT = [[0, '#ffe4bc'], [.07, '#f6b878'], [.18, '#cf7a42'], [.36, '#8a4129'], [.62, '#4d2620'], [1, '#2a1817']].map(([at, c]) => [at, toRgb(c)]);
const heatColour = t => { const i = max(1, HEAT.findIndex(([at]) => t <= at)), [a, from] = HEAT[i - 1], [b, to] = HEAT[i]; return blend(from, to, (t - a) / (b - a)); };
function drawPlasma(g, v, { reach, power, side, stretch, turn }, fed) {
  const size = 300 + (reach - 300) * fed ** .8, strength = power * fed ** .65, pull = v.bend * .5;
  const c = newCanvas(W, H), q = c.getContext('2d'), im = q.createImageData(W, H), rs = sin(v.roll), rc = cos(v.roll), ts = sin(v.tilt), tc = cos(v.tilt);
  const toPlane = (x, y) => { const Y = y * v.distance / (v.distance * ts + y * tc); return [x * (v.distance - Y * tc) / v.distance, Y]; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const dx = (i + .5 - v.x) / v.zoom, dy = (j + .5 - v.y) / v.zoom, x = dx * rc + dy * rs, y = -dx * rs + dy * rc, seen = hypot(x, y) || 1e-6;
    let [X, Y] = toPlane(x, y);
    // behind the hole, search for the point whose bent light ends up in this pixel
    if (y < 0) for (let n = 0; n < 7; n++) { const k = max(.5, 1 - (pull * clamp(-Y / (hypot(X, Y) + 1e-6)) / seen) ** 2); [X, Y] = toPlane(x * k, y * k); }
    const t = Math.atan2(Y, X), a = hypot(X, Y) * (1 + stretch * cos(t - turn)) / (1 - stretch ** 2), far = a / size;
    if (far >= 1 || a < 30) continue;
    const swirl = t + 2.6 * Math.log(a / 100), u = Math.log(a / 60) * 2.6;
    const cloud = layered(cos(swirl) * 1.5 + u, sin(swirl) * 1.5 - u * .6, 51, 5), streak = noise(a / 34, cos(swirl) * 2.2 + 7, 52) + .6 * noise(a / 13, cos(swirl + 1) * 2.6 + 9, 53);
    const texture = max(.12, 1 + cloud * (.6 + .55 * smooth(a, 150, 600)) + streak * .42), towards = 1 - side * cos(t - .35);
    const alpha = strength * (1 - far) ** 1.15 * (.42 + .58 * exp(-far * 5)) * smooth(a, 30, 105) * texture * towards;
    const colour = heatColour(clamp(far * (1.15 - .22 * (texture - 1)) / towards ** .6)), o = (j * W + i) * 4;
    for (let k = 0; k < 3; k++) im.data[o + k] = colour[k] * 255 + (hash(i, j, 6) - .5) * 3;
    im.data[o + 3] = clamp(alpha + (hash(i, j, 7) - .5) * .008) * 255;
  }
  q.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, W, H);
}

// Smooth dust in the gap between two orbits. middle and width are fractions of the gap.
function drawRing(g, v, inner, outer, { middle, width, colours, alpha, soft, seed }) {
  const c = newCanvas(W, H), q = c.getContext('2d'), N = 300;
  for (let u = middle - width * 2.3; u < middle + width * 2.3; u += width / 13) {
    const d = exp(-(((u - middle) / width) ** 2));
    const at = t => { const a = pointAt(inner, t), b = pointAt(outer, t); return project(v, ...a.map((z, k) => z + (b[k] - z) * u)); };
    q.strokeStyle = mix(...colours, clamp((u - middle) / width / 3 + .5));
    for (let i = 0; i < N; i++) {
      const t = i / N * TAU, p = at(t), n = at(t + TAU / N * 1.01);
      q.globalAlpha = clamp(d * alpha * .35 * (.75 + .8 * noise(cos(t) * 2.2 + u, sin(t) * 2.2 + 5, seed)));
      q.lineWidth = max(1, (radiusAt(outer, t) - radiusAt(inner, t)) * width / 13 * 2.4 * p.scale);
      q.beginPath(); q.moveTo(p.x, p.y); q.lineTo(n.x, n.y); q.stroke();
    }
  }
  g.save(); g.filter = `blur(${max(1, soft * v.zoom)}px)`; g.drawImage(c, 0, 0); g.restore();
}

// ---------- suns
const drawStar = (g, x, y, r, { surface, core, halo, haze }) => {
  glow(g, x, y, r * 7, [[0, halo + '80'], [.28, haze + '2a'], [.6, haze + '0b'], [1, haze + '00']]);
  disc(g, x, y, r, surface);
  glow(g, x, y, r * 1.9, [[0, core], [.5, halo + 'bb'], [1, haze + '00']], .75);
};
// No light of its own: a faint glow, stronger on one side, and a hairline of light caught at the edge.
function drawBlackHole(g, v, { radius, hot, halo, haze }) {
  const { x, y, scale } = project(v, 0, 0), r = radius * scale;
  glow(g, x, y, r * 6, [[0, halo + '48'], [.3, haze + '1c'], [1, haze + '00']]);
  glow(g, x - r * .17, y + r * .1, r * 1.55, [[0, hot], [.6, hot + 'bb'], [.72, halo + '40'], [1, haze + '00']], .85);
  glow(g, x, y, r * 1.12, [[0, '#000000'], [.86, '#000000'], [1, '#00000000']]);
  disc(g, x, y, r, '#000000');
  g.strokeStyle = '#fff0da'; g.lineWidth = max(.5, r * .035);
  for (let i = 0; i < 120; i++) { const t = i / 120 * TAU; g.globalAlpha = .9 * (.3 + .7 * (.5 - .5 * cos(t + .5)) ** 1.4); g.beginPath(); g.arc(x, y, r * 1.03, t, t + .06); g.stroke(); }
  g.globalAlpha = 1;
}
function drawSun(g, v, sun) {
  if (sun.kind === 'black hole') return drawBlackHole(g, v, sun);
  const s = project(v, 0, 0); drawStar(g, s.x, s.y, sun.radius * s.scale, sun);
}

// ---------- rocks: a flat fill, one soft shadow away from the sun, a thin lit edge
function drawRock(g, k, light) {
  const path = s => { g.beginPath(); for (let i = 0; i < 84; i++) { const a = i / 84 * TAU, q = k.outline(a) * k.r * s; g.lineTo(cos(a + k.spin) * q, sin(a + k.spin) * q); } g.closePath(); };
  const r = k.r * 1.1, x = k.lightX, y = k.lightY, colour = mix(ROCK_COLOURS[k.colour], light.tint, light.amount);
  const dark = mix(colour, SHADOW, .9), edge = clamp(.46 + k.front * .3, .12, .68);
  g.save(); g.translate(k.x, k.y); g.lineJoin = 'round';
  path(1); g.fillStyle = mix(colour, light.distance, k.far * .5); g.fill();
  g.save(); g.clip();
  const d = g.createLinearGradient(-x * r, -y * r, x * r, y * r);
  d.addColorStop(0, dark); d.addColorStop(max(0, edge - .21), dark); d.addColorStop(min(1, edge + .21), dark + '00');
  g.fillStyle = d; g.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3); g.restore();
  if (k.r > 3) {
    const e = g.createLinearGradient(-x * r * .1, -y * r * .1, x * r, y * r);
    e.addColorStop(0, light.edge[0] + '00'); e.addColorStop(1, light.edge[1]);
    g.globalAlpha = .8 * clamp(.45 + k.front * .6, .15, 1); g.strokeStyle = e; g.lineWidth = max(.7, k.r * .06); path(.975); g.stroke();
  }
  g.restore();
}

// How many orbits are in use. An empty system already shows its first orbit.
const usedOrbits = (system, count) => count ? system.orbits.indexOf(system.slots[count - 1].orbit) + 1 : 1;

// A ring appears once every slot of the group inside it is taken. A system ends at SYSTEM_SIZE slots,
// so its outermost group is complete, and may earn a ring, with the very last rock.
function visibleRings(system, count) {
  const { orbits, slots } = buildSystem(system);
  return system.rings.filter(ring => count > slots.findLastIndex(s => s.orbit.group === ring.after)).map(ring => {
    const i = orbits.findLastIndex(o => o.group === ring.after);
    return { ring, inner: orbits[i], outer: orbits[i + 1] };
  });
}

// ---------- the whole picture: the first `count` rocks of a system at a time in seconds
function drawSystem(g, system, count, view, time = 0) {
  drawBackdrop(g, system, count, view);
  drawBodies(g, system, count, view, time);
}

// Everything that stands still
function drawBackdrop(g, system, count, view) {
  const v = { ...view, bend: system.sun.bend ?? 0 };
  buildSystem(system);
  drawSpace(g, v, system);
  if (v.bend) bendBackground(g, v);
  if (system.plasma && count) drawPlasma(g, v, system.plasma, count / SYSTEM_SIZE);
  visibleRings(system, count).forEach(({ ring, inner, outer }) => drawRing(g, v, inner, outer, ring));
}

// The orbits, the rocks and the sun
function drawBodies(g, system, count, view, time) {
  const v = { ...view, bend: system.sun.bend ?? 0 };
  const { orbits, slots } = buildSystem(system), { light } = system, days = slots.slice(0, count);
  const used = usedOrbits(system, count), extent = orbits[used - 1].a * 1.1, sun = project(v, 0, 0);
  const drawOrbits = front => {
    g.strokeStyle = light.orbit;
    for (const o of orbits.slice(0, used)) for (let i = 0; i < 120; i++) {
      const p = [0, 1, 2, 3].map(j => project(v, ...pointAt(o, i / 120 * TAU + j * TAU / 360)));
      if ((p[1].z >= 0) !== front) continue;
      g.globalAlpha = min(1, .2 * p[0].scale / v.zoom); g.lineWidth = .8 * p[0].scale / v.zoom * max(.6, min(1, v.zoom));
      g.beginPath(); p.forEach((q, j) => j ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke();
    }
    g.globalAlpha = 1;
  };
  const rocks = days.map(s => {
    const [X, Y, Z] = pointAt(s.orbit, angleAt(system, s, time)), p = project(v, X, Y, Z + s.lift), l = hypot(p.x - sun.x, p.y - sun.y) || 1;
    return { ...s, ...p, r: s.size * p.scale * ROCK_SCALE, lightX: (sun.x - p.x) / l, lightY: (sun.y - p.y) / l, front: p.z / hypot(X, Y), far: clamp(.35 - p.z / extent / 1.75, 0, .62) };
  }).sort((a, b) => a.z - b.z);
  drawOrbits(false); rocks.filter(k => k.z < 0).forEach(k => drawRock(g, k, light));
  drawSun(g, v, system.sun);
  drawOrbits(true); rocks.filter(k => k.z >= 0).forEach(k => drawRock(g, k, light));
}

// A camera that shows every orbit and ring of the first `count` rocks. The sun sits at a focus, so it ends up off-centre.
function fitCamera(system, count = SYSTEM_SIZE, margin = 24, tilt = .66) {
  const { orbits } = buildSystem(system), used = orbits.slice(0, usedOrbits(system, count));
  const paths = used.map(o => t => pointAt(o, t));
  for (const { ring, inner, outer } of visibleRings(system, count)) {
    const u = ring.middle + 2.3 * ring.width;
    paths.push(t => { const b = pointAt(outer, t); return pointAt(inner, t).map((z, k) => z + (b[k] - z) * u); });
  }
  const flat = camera({ x: 0, y: 0, tilt, bend: system.sun.bend ?? 0 }), points = paths.flatMap(path => Array.from({ length: 180 }, (_, i) => project(flat, ...path(i / 180 * TAU))));
  const left = min(...points.map(p => p.x)), right = max(...points.map(p => p.x)), top = min(...points.map(p => p.y)), bottom = max(...points.map(p => p.y));
  const zoom = min((W - 2 * margin) / (right - left), (H - 2 * margin) / (bottom - top));
  return camera({ tilt, zoom, x: W / 2 - (left + right) / 2 * zoom, y: H / 2 - (top + bottom) / 2 * zoom });
}
