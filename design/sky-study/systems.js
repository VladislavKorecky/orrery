// What makes each system different. Distances are in world units, angles in radians.
// group: number of orbits, how stretched they are, where they point, the gap before them, how far they lean out of the plane
const group = (orbits, stretch, turn, gap, lean) => ({ orbits, stretch, turn, gap, lean });
const ring = (after, middle, width, alpha, soft, seed, ...colours) => ({ after, middle, width, alpha, soft, seed, colours });

const SYSTEMS = [
  {
    name: 'Yellow sun', orbitSeed: 12, rockSeed: 58, first: 190,
    groups: [group(3, .08, .6, 0, .012), group(4, .2, 1.8, 190, -.012), group(6, .14, 2.5, 250, .012), group(8, .18, 1.5, 330, -.012)],
    sun: { radius: 62, surface: '#fff0d6', core: '#ffe9c4', halo: '#ffc27a', haze: '#ff9b4a' },
    light: { tint: '#ffffff', amount: 0, edge: ['#ffcf8a', '#ffe2b4'], distance: '#3a2a20', orbit: '#e8b878' },
    background: '#050507',
    nebula: { seed: 4, colours: ['#6b4428', '#4a5238', '#38404a'], angle: -.9, width: .34, strength: .84 },
    rings: [ring(1, .5, .11, .32, 14, 3, '#b98d62', '#8e8a68'), ring(2, .4, .1, .28, 18, 8, '#8e8a68', '#6f7a5c'), ring(2, .68, .028, .3, 6, 9, '#8b9a94', '#6f8088')],
  },
  {
    // small and dim, so the orbits huddle close around it
    name: 'Red dwarf', orbitSeed: 31, rockSeed: 71, first: 135,
    groups: [group(5, .05, 2.2, 0, .01), group(6, .08, .9, 200, -.01), group(5, .1, 3.6, 270, .012), group(8, .1, 2.8, 320, -.01)],
    sun: { radius: 40, surface: '#ffb08a', core: '#ff9468', halo: '#e2502e', haze: '#a82a1c' },
    light: { tint: '#c4563a', amount: .16, edge: ['#ff7a4e', '#ffb394'], distance: '#3a1a16', orbit: '#c8785c' },
    background: '#070405',
    nebula: { seed: 27, colours: ['#5e2420', '#4a2c26', '#33262c'], angle: .7, width: .3, strength: .72 },
    rings: [ring(1, .5, .16, .36, 22, 5, '#a8543a', '#7a4632'), ring(2, .34, .03, .3, 6, 11, '#c08a6a', '#96624c'), ring(2, .6, .03, .26, 6, 13, '#a8543a', '#7a4632')],
  },
  {
    // huge and fierce, so nothing orbits near it and the gaps are wide
    name: 'Blue giant', orbitSeed: 44, rockSeed: 83, first: 470,
    groups: [group(2, .06, 1.1, 0, .01), group(5, .12, 2.6, 330, -.012), group(5, .17, 3.4, 380, .012), group(8, .14, 2.6, 380, -.01)],
    sun: { radius: 128, surface: '#f2f8ff', core: '#e6f1ff', halo: '#8fbcf0', haze: '#4a7fd0' },
    light: { tint: '#a9c4e0', amount: .14, edge: ['#9cc4f2', '#e4f0ff'], distance: '#1c2838', orbit: '#8fb0d4' },
    background: '#04060b',
    nebula: { seed: 63, colours: ['#24405e', '#2c4a52', '#38405c'], angle: -.35, width: .36, strength: .78 },
    rings: [ring(0, .5, .035, .34, 7, 3, '#a8c0d4', '#7f9cb4'), ring(1, .3, .025, .34, 6, 8, '#a8c0d4', '#7f9cb4'), ring(1, .5, .05, .3, 9, 9, '#7f9cb4', '#5c7c94'), ring(1, .7, .025, .34, 6, 10, '#a8c0d4', '#7f9cb4'), ring(2, .5, .11, .24, 18, 12, '#6f8c9c', '#54707c')],
  },
  {
    // the tiny core of a dead star, still inside the shell of gas it threw off
    name: 'White dwarf', orbitSeed: 52, rockSeed: 97, first: 200,
    groups: [group(4, .24, .4, 0, .012), group(5, .27, 1.2, 240, -.012), group(5, .22, 2, 300, .01), group(8, .2, 1.2, 330, -.01)],
    sun: { radius: 27, surface: '#ffffff', core: '#ffffff', halo: '#c8e6e4', haze: '#6fa8a8' },
    light: { tint: '#d4dcd8', amount: .12, edge: ['#cfe6e2', '#ffffff'], distance: '#202c2c', orbit: '#a4bcb6' },
    background: '#040607',
    nebula: { seed: 78, colours: ['#1e3436', '#2a3834', '#3a2e34'], angle: 1.2, width: .3, strength: .4 },
    shell: { radius: 3900, colours: ['#3f7a78', '#8a4c54'], strength: .5 },
    rings: [ring(1, .5, .07, .28, 12, 4, '#8fb0a8', '#6c8c88')],
  },
  {
    // two stars circling each other in the middle
    name: 'Twin suns', orbitSeed: 66, rockSeed: 109, first: 330,
    groups: [group(3, .07, .2, 0, .012), group(5, .16, 5.2, 230, -.012), group(6, .13, 4.4, 300, .012), group(8, .17, 5.2, 330, -.01)],
    sun: { pair: [
      { at: [-92, -34], radius: 66, surface: '#ffe6c0', core: '#ffd8a0', halo: '#f5a55a', haze: '#d8743a' },
      { at: [118, 44], radius: 38, surface: '#eef5ff', core: '#e2eeff', halo: '#94b8ec', haze: '#5a80c8' },
    ] },
    light: { tint: '#d8c8b8', amount: .06, edge: ['#ffcf9a', '#f4ecec'], distance: '#2e2830', orbit: '#c0a890' },
    background: '#060509',
    nebula: { seed: 91, colours: ['#5e4030', '#443a4c', '#2c4058'], angle: -1.3, width: .32, strength: .76 },
    rings: [ring(0, .5, .08, .28, 10, 3, '#b98d62', '#9a7a62'), ring(1, .38, .06, .3, 12, 6, '#b98d62', '#94785e'), ring(1, .64, .05, .3, 10, 8, '#8298b4', '#647c9c')],
  },
  {
    // no star at all: the light comes from matter falling in
    name: 'Black hole', orbitSeed: 75, rockSeed: 127, first: 400,
    groups: [group(3, .1, 3, 0, .01), group(4, .22, 4.2, 280, -.012), group(6, .18, 5, 340, .012), group(8, .2, 4.2, 330, -.01)],
    sun: { kind: 'black hole', radius: 74, hot: '#fff2dc', halo: '#f0a860', haze: '#a8532c' },
    light: { tint: '#8c8078', amount: .2, edge: ['#f0b070', '#ffe0b8'], distance: '#1c1816', orbit: '#9c8468' },
    background: '#030303',
    nebula: { seed: 118, colours: ['#38281e', '#2a2826', '#24282c'], angle: .3, width: .26, strength: .5 },
    rings: [ring(0, .45, .05, .34, 8, 3, '#c08850', '#8c6242'), ring(1, .5, .14, .24, 20, 7, '#7c6a58', '#5c5048')],
  },
];
