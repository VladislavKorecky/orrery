// The looks come from design/sky-study/engine.js, which draws the same things on a 2D canvas.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

/** Screen pixels to clip space, with the depth of the system mapped onto the depth buffer. */
const PLACE = `
uniform vec2 screen;
vec4 place(vec2 at, float z) { return vec4(at.x / screen.x * 2. - 1., 1. - at.y / screen.y * 2., -z / 6000., 1.); }
`;

const WHOLE_SCREEN = `${HEAD}
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;

/** The nebula, drawn once into an image. */
export const NEBULA = {
  vertex: WHOLE_SCREEN,
  fragment: `${HEAD}
uniform vec2 pixels; uniform float unit;
uniform vec3 background; uniform vec3 colours[3];
uniform float seed, angle, width, strength;
out vec4 colour;
float hash(int x, int y, int s) {
  int h = (x * 374761393) ^ (y * 668265263) ^ (s * 1274126177);
  h = (h ^ int(uint(h) >> 13)) * 1274126177;
  return float(uint(h) ^ (uint(h) >> 16)) / 4294967296.;
}
float noise(vec2 p, int s) {
  vec2 c = floor(p), f = p - c, u = f * f * (3. - 2. * f); int i = int(c.x), j = int(c.y);
  return mix(mix(hash(i, j, s), hash(i + 1, j, s), u.x), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u.x), u.y) - .5;
}
float layered(vec2 p, int s, int octaves) {
  float a = 1., t = 0.;
  for (int i = 0; i < octaves; i++) { t += a * noise(p, s + i); a *= .5; p *= 2.1; }
  return t;
}
void main() {
  // The study's picture is 600 by 1000 units; here it continues in all directions.
  vec2 at = vec2(gl_FragCoord.x - pixels.x / 2., pixels.y / 2. - gl_FragCoord.y) / unit;
  int s = int(seed);
  float across = (at.x * cos(angle) + at.y * sin(angle)) / 600. / width, band = exp(-across * across);
  vec2 p = (at + vec2(300., 500.)) / 184.;
  float a = layered(p, s, 3), b = layered(p + vec2(3., 9.), s + 20, 3);
  float cloud = smoothstep(-.35, .75, layered(p + vec2(a, b) * 1.3, s + 40, 4)) * (.25 + .75 * band);
  float t = smoothstep(-.5, .5, b);
  vec3 dust = t < .5 ? mix(colours[0], colours[1], t * 2.) : mix(colours[1], colours[2], t * 2. - 1.);
  float grain = hash(int(gl_FragCoord.x), int(gl_FragCoord.y), 5) - .5;
  colour = vec4(mix(background, dust, clamp(cloud * strength + grain * .012, 0., 1.)) + grain / 255., 1.);
}`,
};

/** The stars, drawn once over the nebula. */
export const STARS = {
  vertex: `${HEAD}${PLACE}
layout(location = 0) in vec4 star;
out float alpha, radius;
void main() { radius = star.z; alpha = star.w; gl_Position = place(star.xy, 0.); gl_PointSize = star.z * 2. + 2.; }`,
  fragment: `${HEAD}
in float alpha, radius; out vec4 colour;
void main() {
  float d = length(gl_PointCoord - .5) * (radius * 2. + 2.);
  colour = vec4(alpha * clamp(radius + .5 - d, 0., 1.));
}`,
};

/** The finished background. */
export const COPY = {
  vertex: WHOLE_SCREEN,
  fragment: `${HEAD}
uniform sampler2D image; out vec4 colour;
void main() { colour = texelFetch(image, ivec2(gl_FragCoord.xy), 0); }`,
};

/** Every rock in one call. The places arrive in a small texture, two texels for each rock. */
export const ROCKS = {
  vertex: `${HEAD}${PLACE}
layout(location = 0) in vec3 corner;
layout(location = 1) in vec2 rock;
uniform sampler2D places; uniform vec3 palette[8]; uniform float dim; uniform ivec2 focus;
out vec2 inside; out float rim; flat out vec4 light; flat out vec3 fill; flat out float radius, bright;
void main() {
  int row = int(rock.x); bright = row == focus.x || row == focus.y ? 1. : 1. - dim;
  vec4 at = texelFetch(places, ivec2(0, int(rock.x)), 0);
  light = texelFetch(places, ivec2(1, int(rock.x)), 0);
  inside = corner.xy; rim = corner.z; fill = palette[int(rock.y)]; radius = at.w;
  gl_Position = place(at.xy + corner.xy * at.w, at.z);
}`,
  fragment: `${HEAD}
in vec2 inside; in float rim; flat in vec4 light; flat in vec3 fill; flat in float radius, bright;
uniform vec3 shadow, distant, edge[2];
out vec4 colour;
void main() {
  float front = light.z, towards = dot(inside, light.xy);
  float terminator = clamp(.46 + front * .3, .12, .68);
  float shade = 1. - clamp(((towards + 1.) / 2. - terminator + .21) / .42, 0., 1.);
  vec3 body = mix(mix(fill, distant, light.w * .5), mix(fill, shadow, .9), shade);
  float glint = clamp((towards + .1) / 1.1, 0., 1.);
  float lit = glint * .8 * clamp(.45 + front * .6, .15, 1.) * smoothstep(0., .4, rim) * smoothstep(3., 7., radius);
  colour = vec4(mix(body, mix(edge[0], edge[1], glint), lit) * bright, 1.);
}`,
};

/** The glow and the body of the sun on one square. */
export const SUN = {
  vertex: `${HEAD}${PLACE}
uniform vec3 sun; uniform float reach;
out vec2 at;
void main() {
  at = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * reach;
  gl_Position = place(sun.xy + at * sun.z, 0.);
}`,
  fragment: `${HEAD}
in vec2 at;
uniform vec3 sun, surface, core, halo, haze; uniform bool bodyOnly; uniform float dim;
out vec4 colour;
vec4 over(vec4 below, vec4 c) { c.rgb *= c.a; return c + below * (1. - c.a); }
vec4 step4(float t, vec4 a, float ta, vec4 b, float tb) { return mix(a, b, clamp((t - ta) / (tb - ta), 0., 1.)); }
void main() {
  float d = length(at);
  if (bodyOnly) { if (d > 1.) discard; colour = vec4(0.); return; }
  float t = d / 7.;
  vec4 wide = t < .28 ? step4(t, vec4(halo, .5), 0., vec4(haze, .165), .28)
    : t < .6 ? step4(t, vec4(haze, .165), .28, vec4(haze, .043), .6) : step4(t, vec4(haze, .043), .6, vec4(haze, 0.), 1.);
  colour = over(vec4(0.), wide);
  colour = over(colour, vec4(surface, clamp((1. - d) * sun.z + .5, 0., 1.)));
  t = d / 1.9;
  vec4 close = t < .5 ? step4(t, vec4(core, 1.), 0., vec4(halo, .733), .5) : step4(t, vec4(halo, .733), .5, vec4(haze, 0.), 1.);
  close.a *= .75;
  colour = over(colour, close);
  // The body still hides what is behind it, and the glow lets more of it through.
  // Blue goes first, so that it burns down to a warm ember.
  colour *= vec4(1. - dim * vec3(.92, 1.04, 1.12), mix(1., 1. - dim, step(1., d)));
  // A little grain keeps the wide glow free of visible steps.
  colour.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255. * step(.004, colour.a);
}`,
};

/** The orbits: one thin rectangle for every short piece. */
export const ORBITS = {
  vertex: `${HEAD}${PLACE}
layout(location = 0) in vec3 from;
layout(location = 1) in vec3 to;
uniform vec4 view; uniform vec2 eye; uniform float pixel;
out float side; flat out float halfWidth, near;
vec4 project(vec3 p) {
  float up = p.y * sin(view.w) - p.z * cos(view.w), z = p.y * cos(view.w) + p.z * sin(view.w), c = cos(eye.y), s = sin(eye.y);
  float nearness = eye.x / (eye.x - z);
  return vec4(view.xy + vec2(p.x * c - up * s, p.x * s + up * c) * nearness * view.z, z, nearness);
}
void main() {
  vec4 a = project(from), b = project(to), p = (gl_VertexID & 1) == 0 ? a : b;
  vec2 along = b.xy - a.xy; along /= max(length(along), 1e-4);
  near = p.w;
  halfWidth = pixel * near * clamp(view.z * 1.6, .6, 1.) / 2.;
  side = ((gl_VertexID & 2) == 0 ? -1. : 1.) * (halfWidth + 1.);
  // A little farther away than it is, so that a rock always covers its own orbit
  gl_Position = place(p.xy + vec2(-along.y, along.x) * side, p.z - 60.);
}`,
  fragment: `${HEAD}
in float side; flat in float halfWidth, near;
uniform vec3 tint; out vec4 colour;
void main() {
  float alpha = min(1., .2 * near) * clamp(halfWidth + .5 - abs(side), 0., 1.) * min(1., halfWidth * 2.);
  colour = vec4(tint * alpha, alpha);
}`,
};
