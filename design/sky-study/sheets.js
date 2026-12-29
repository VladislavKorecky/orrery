// Picks what to draw from the address: ?sheet=systems, close, growth or zoom
const [yellow] = SYSTEMS;
const SHEETS = {
  systems: SYSTEMS.map(s => [s.name, g => drawSystem(g, s, SYSTEM_SIZE, camera({ zoom: fitZoom(s) }))]),
  close: SYSTEMS.map(s => [s.name, g => drawSystem(g, s, SYSTEM_SIZE, camera({ zoom: .5, x: 290, y: 450 }))]),
  growth: [1, 30, 236].map(n => [n === 1 ? 'The first rock' : `${n} rocks`, g => drawSystem(g, yellow, n, camera({ zoom: fitZoom(yellow, n) * .82, y: 470 }))]),
  zoom: [[1, 'A full system'], [2.5, 'Zoomed in 2.5 times'], [6, 'Zoomed in 6 times']].map(([k, name]) =>
    [name, g => drawSystem(g, yellow, SYSTEM_SIZE, camera({ zoom: fitZoom(yellow) * k, x: k > 1 ? 290 : 300, y: k > 5 ? 430 : k > 1 ? 440 : 490 }))]),
};
for (const [name, draw] of SHEETS[new URLSearchParams(location.search).get('sheet')] ?? SHEETS.systems) {
  const figure = document.createElement('figure'), canvas = newCanvas(W * 2, H * 2), caption = document.createElement('figcaption');
  const g = canvas.getContext('2d'); g.scale(2, 2); draw(g);
  caption.textContent = name; figure.append(canvas, caption); document.querySelector('main').append(figure);
}
document.body.dataset.ready = 'true';
