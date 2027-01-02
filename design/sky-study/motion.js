// The yellow sun in motion, at any number of rocks, tilt and zoom. Start values can be given in the address: ?count=365&tilt=1.2
const system = buildSystem(SYSTEMS[0]), canvas = document.querySelector('canvas'), form = document.querySelector('form'), g = canvas.getContext('2d');
const inputs = Object.fromEntries([...form.elements].filter(e => e.type === 'range').map(e => [e.id, e]));
for (const [name, value] of new URLSearchParams(location.search)) if (inputs[name]) inputs[name].value = value;
for (const n of [0, 1, 7, 30, 236, 365, 1000]) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: n });
  button.onclick = () => { inputs.count.value = n; update(); };
  document.querySelector('#counts').append(button);
}

const space = newCanvas(1200, 2000), backdrop = newCanvas(1200, 2000);
for (const c of [space, backdrop]) c.getContext('2d').scale(2, 2);
g.scale(2, 2);
drawSpace(space.getContext('2d'), camera(), system);

let view, count, time = Date.now() / 1000, last = performance.now();
function update() {
  for (const { id, value } of Object.values(inputs)) form.querySelector(`output[for=${id}]`).textContent = value;
  count = +inputs.count.value;
  const tilt = +inputs.tilt.value, fit = fitCamera(system, count, 60, tilt), k = +inputs.zoom.value;
  view = { ...fit, zoom: fit.zoom * k, x: 300 + (fit.x - 300) * k, y: 500 + (fit.y - 500) * k };
  const b = backdrop.getContext('2d');
  b.drawImage(space, 0, 0, W, H);
  visibleRings(system, count).forEach(({ ring, inner, outer }) => drawRing(b, view, inner, outer, ring));
}
form.addEventListener('input', update);
update();

requestAnimationFrame(function frame(now) {
  time += Math.min(.1, (now - last) / 1000) * inputs.speed.value; last = now;
  g.drawImage(backdrop, 0, 0, W, H);
  drawBodies(g, system, count, view, time);
  requestAnimationFrame(frame);
});
