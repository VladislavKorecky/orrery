# Sky

## Composition

The sky is a single, endless, animated system. Rocks move along their orbits, and the view can be zoomed, panned and tilted, from almost level with the orbits to nearly top-down.

The overall composition is designed in advance. The individual rocks vary; the arrangement does not. Because the system has no final size, what gets designed is a growth rule that has to look good with 1 rock, with 30 and with several thousand.

A designed sun sits at the centre. It is part of the visual style, not something the owner draws, and it does not change as rocks are added.

## Slots

The layout is a deterministic function from a slot number to an orbit.

- A rock takes the next free slot when it is added and keeps it permanently.
- Slots follow the order of adding, not the date. Missed days therefore leave no holes, and back-dating does not move existing rocks.
- A slot must suit a rock of any size, since size can be edited later.

## Motion

Positions are calculated, not simulated: a rock's position depends only on its slot and the current time. There is no gravity or collision physics.

## Visual style

Fake 3D: the orbits are seen at an angle, near rocks are larger and in front, and far ones pass behind the sun. The rocks themselves are flat 2D sprites that always face the viewer, so tilting never distorts a drawing.

Rocks are plain flat fills without surface texture. Light and shadow alone make them sit in the scene. The palette is small and earthy: browns, greens and stone tones. Rocks look like rocks, not symbols.

Space is dark but not empty: dim white stars and smooth, subtle dust give it atmosphere. The drawn outline is the rock's silhouette and stays recognisable up close.

Light comes from the sun. Rocks between the sun and the viewer get extra light, so the nearest ones never turn black.

Thin or open shapes almost disappear when zoomed out, so they need a minimum stroke thickness or a faint glow.

## Performance

A mid-range phone is the target, for frame rate as well as heat and battery. Working assumptions, to be checked by the prototype:

- Several thousand moving rocks are feasible when drawn in batches on the GPU.
- Unique hand-drawn shapes are the main rendering cost. Distant rocks can use a simplified form.
- Capping the frame rate and pausing while the app is hidden keep battery use acceptable.

The reference load is 3,000 rocks, roughly eight years of daily use.

## Open questions

- What does the sun look like?
- How do orbits fill up? One candidate is rings that complete one after another, so that something is always close to finished.
- Which colours are in the palette?
- How does a new rock enter the sky?
- How does the sky behave when the system asks for reduced motion?
