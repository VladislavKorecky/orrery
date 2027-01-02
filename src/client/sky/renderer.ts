import type { Point } from '../../shared/rock.ts';
import { type Orbit, pointAt } from './layout.ts';
import { random, TAU } from './maths.ts';
import { triangulate } from './mesh.ts';
import { COPY, NEBULA, ORBITS, ROCKS, STARS, SUN } from './shaders.ts';
import { ROCK_COLOURS, SHADOW, type System, toRgb } from './systems.ts';
import { EYE, ROLL, type Size, type View } from './view.ts';

export type Look = { outline: Point[]; colour: number };
/** How much the sun and the rocks are dimmed, from 0 to 1, and two rows that stay bright, or -1. */
export type Focus = { dim: number; rows: [number, number] };
/** Numbers per rock: x, y, depth and radius, then the light's direction, how far in front, how far away. */
export const PLACE_NUMBERS = 8;
/** Places that fit into the texture; a full system and the rock that is being added. */
const MOST_ROCKS = 1024;

/** Draws one system with WebGL 2. Everything is given in CSS pixels. */
export function createRenderer(gl: WebGL2RenderingContext, system: System) {
  const nebula = program(gl, NEBULA);
  const stars = program(gl, STARS);
  const copy = program(gl, COPY);
  const rocks = program(gl, ROCKS);
  const sun = program(gl, SUN);
  const orbits = program(gl, ORBITS);

  const nothing = gl.createVertexArray();
  const starShapes = shapes(gl, [[0, 4]]);
  const orbitShapes = shapes(gl, [[0, 3], [1, 3]], 1); // prettier-ignore
  const rockShapes = shapes(gl, [[0, 3], [1, 2]]); // prettier-ignore
  const rockIndices = gl.createBuffer();
  gl.bindVertexArray(rockShapes.array);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rockIndices);

  const places = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, places);
  unfiltered(gl);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PLACE_NUMBERS / 4, MOST_ROCKS);
  const background = gl.createFramebuffer();
  let backgroundImage: WebGLTexture | null = null;

  let size: Size = { width: 1, height: 1 };
  let ratio = 1;
  let rockCorners = 0;

  // The stars and the nebula stand still, so they are drawn once for every size of the screen.
  function drawBackground() {
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    gl.deleteTexture(backgroundImage);
    backgroundImage = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, backgroundImage);
    unfiltered(gl);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, background);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      backgroundImage,
      0,
    );
    gl.viewport(0, 0, width, height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(nothing);
    const unit = Math.min(size.width / 600, size.height / 1000);
    nebula.use({
      pixels: [width, height],
      unit: unit * ratio,
      background: toRgb(system.background),
      colours: system.nebula.colours.flatMap(toRgb),
      seed: system.nebula.seed,
      angle: system.nebula.angle,
      width: system.nebula.width,
      strength: system.nebula.strength,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const points = scatterStars(system, size, unit).map((n, i) => (i % 4 === 3 ? n : n * ratio));
    starShapes.fill(points);
    gl.bindVertexArray(starShapes.array);
    gl.enable(gl.BLEND);
    // The image is later drawn upright, while textures start at the bottom like the screen does.
    stars.use({ screen: [width, height] });
    gl.drawArrays(gl.POINTS, 0, points.length / 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);

  return {
    resize(to: Size, pixelRatio: number) {
      size = to;
      ratio = pixelRatio;
      drawBackground();
    },

    setOrbits(used: Orbit[]) {
      orbitShapes.fill(
        used.flatMap((orbit) => {
          // Enough pieces that the line stays round, and on the rocks, when zoomed in all the way
          const pieces = Math.ceil(Math.sqrt(250 * orbit.a));
          const points = Array.from({ length: pieces + 1 }, (_, i) =>
            pointAt(orbit, (i / pieces) * TAU),
          );
          return points.slice(1).flatMap((point, i) => [...points[i]!, ...point]);
        }),
      );
    },

    setRocks(looks: Look[]) {
      const corners: number[] = [];
      const indices: number[] = [];
      looks.forEach(({ outline, colour }, rock) => {
        const mesh = triangulate(outline);
        const first = corners.length / 5;
        for (const index of mesh.indices) indices.push(first + index);
        for (let i = 0; i < mesh.vertices.length; i += 3)
          corners.push(
            mesh.vertices[i]!,
            mesh.vertices[i + 1]!,
            mesh.vertices[i + 2]!,
            rock,
            colour,
          );
      });
      rockShapes.fill(corners);
      gl.bindVertexArray(rockShapes.array);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
      rockCorners = indices.length;
    },

    /** Draws one frame. The numbers are PLACE_NUMBERS for every rock, in the order of setRocks. */
    draw(
      view: View,
      sunAt: { x: number; y: number; radius: number },
      numbers: Float32Array,
      { dim, rows }: Focus,
    ) {
      const screen = [size.width, size.height];
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, backgroundImage);
      gl.bindVertexArray(nothing);
      copy.use({ image: 0 });
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      if (rockCorners) {
        gl.bindTexture(gl.TEXTURE_2D, places);
        const count = numbers.length / PLACE_NUMBERS;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, count, gl.RGBA, gl.FLOAT, numbers);
        gl.bindVertexArray(rockShapes.array);
        rocks.use({
          screen,
          places: 0,
          palette: ROCK_COLOURS.flatMap(toRgb),
          shadow: toRgb(SHADOW),
          distant: toRgb(system.light.distance),
          edge: system.light.edge.flatMap(toRgb),
          dim,
          focus: rows,
        });
        gl.drawElements(gl.TRIANGLES, rockCorners, gl.UNSIGNED_INT, 0);
      }

      // The glow colours what is behind the sun; only its body hides the orbits there.
      gl.enable(gl.BLEND);
      gl.bindVertexArray(nothing);
      const look = {
        screen,
        sun: [sunAt.x, sunAt.y, sunAt.radius],
        surface: toRgb(system.sun.surface),
        core: toRgb(system.sun.core),
        halo: toRgb(system.sun.halo),
        haze: toRgb(system.sun.haze),
        dim,
      };
      gl.depthMask(false);
      sun.use({ ...look, reach: 7, bodyOnly: 0 });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
      sun.use({ ...look, reach: 1, bodyOnly: 1 });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.depthMask(false);
      gl.bindVertexArray(orbitShapes.array);
      orbits.use({
        screen,
        view: [view.x, view.y, view.zoom, view.tilt],
        eye: [EYE, ROLL],
        pixel: 1 / Math.min(ratio, 1.5),
        tint: toRgb(system.light.orbit),
      });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, orbitShapes.count());
      gl.depthMask(true);
    },
  };
}
export type Renderer = ReturnType<typeof createRenderer>;

/** Stars as x, y, radius and brightness. They thin out away from the band of the nebula. */
function scatterStars({ nebula }: System, { width, height }: Size, unit: number): number[] {
  const stars: number[] = [];
  const columns = Math.ceil((width / unit / 600 - 1) / 2);
  const rows = Math.ceil((height / unit / 1000 - 1) / 2);
  for (let column = -columns; column <= columns; column++)
    for (let row = -rows; row <= rows; row++) {
      const R = random(nebula.seed + 100 + column * 31 + row * 1009);
      for (let i = 0; i < 1150; i++) {
        const x = (column + R() - 0.5) * 600;
        const y = (row + R() - 0.5) * 1000;
        const across = (x * Math.cos(nebula.angle) + y * Math.sin(nebula.angle)) / 600;
        if (R() > 0.4 + 0.6 * Math.exp(-((across / nebula.width) ** 2))) continue;
        const b = R();
        stars.push(width / 2 + x * unit, height / 2 + y * unit);
        stars.push((0.55 + b ** 7 * 1.2) * unit, 0.2 + b ** 3 * 0.6);
      }
    }
  return stars;
}

function unfiltered(gl: WebGL2RenderingContext) {
  for (const which of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, which, gl.NEAREST);
}

/** A buffer of numbers that are read in groups, one group for every [location, length]. */
function shapes(gl: WebGL2RenderingContext, attributes: [number, number][], divisor = 0) {
  const array = gl.createVertexArray();
  const buffer = gl.createBuffer();
  const stride = attributes.reduce((sum, [, length]) => sum + length, 0);
  let count = 0;
  let offset = 0;
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [location, length] of attributes) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, length, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(location, divisor);
    offset += length;
  }
  return {
    array,
    count: () => count,
    fill(numbers: number[]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.STATIC_DRAW);
      count = numbers.length / stride;
    },
  };
}

function program(gl: WebGL2RenderingContext, source: { vertex: string; fragment: string }) {
  const made = gl.createProgram();
  for (const [type, text] of [
    [gl.VERTEX_SHADER, source.vertex],
    [gl.FRAGMENT_SHADER, source.fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = (gl.getAttachedShaders(made) ?? []).map((shader) => gl.getShaderInfoLog(shader));
    throw new Error(`A shader does not work: ${[...logs, gl.getProgramInfoLog(made)].join('\n')}`);
  }
  const uniforms = new Map<string, WebGLActiveInfo & { at: WebGLUniformLocation }>();
  const many = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS) ?? 0;
  for (let i = 0; i < many; i++) {
    const { name, type, size } = gl.getActiveUniform(made, i)!;
    uniforms.set(name.replace('[0]', ''), {
      name,
      type,
      size,
      at: gl.getUniformLocation(made, name)!,
    });
  }

  return {
    use(values: Record<string, number | number[]>) {
      gl.useProgram(made);
      for (const [name, value] of Object.entries(values)) {
        const uniform = uniforms.get(name);
        if (!uniform) continue;
        const list = typeof value === 'number' ? [value] : value;
        if (uniform.type === gl.FLOAT) gl.uniform1fv(uniform.at, list);
        else if (uniform.type === gl.FLOAT_VEC2) gl.uniform2fv(uniform.at, list);
        else if (uniform.type === gl.FLOAT_VEC3) gl.uniform3fv(uniform.at, list);
        else if (uniform.type === gl.FLOAT_VEC4) gl.uniform4fv(uniform.at, list);
        else if (uniform.type === gl.INT_VEC2) gl.uniform2iv(uniform.at, list);
        else gl.uniform1iv(uniform.at, list);
      }
    },
  };
}
