# Sky

The sky study in [`design/sky-study`](../design/sky-study) draws everything described here and holds the exact colours, sizes and formulas. It needs a browser with canvas filter support, such as Chrome or Firefox; without it, the dust rings look hard-edged. Serve the repository root with any static file server and open `/design/sky-study/?sheet=systems`. The other sheets are `close`, `growth`, `zoom` and `plasma`. The yellow sun in motion, at any number of rocks, tilt and zoom, is at `/design/sky-study/motion.html`.

![The five systems, each with 1,000 rocks](images/systems.jpg)

## Systems

The sky is a series of solar systems. Each holds 1,000 rocks, a little under three years of daily use. When one is full, the next rock starts a new system around a different sun. The systems always come in the order listed below. If the list runs out, it starts again with new orbit layouts. Full systems stay as they are and can be visited at any time.

All systems share the same rules, rocks and art style. They differ in their sun, light, background, dust and orbit layout:

| System | Character |
|---|---|
| Yellow sun | Warm and calm, with an earthy nebula. The first system. |
| Red dwarf | A small, dim sun with orbits huddled close, in rust and dark red |
| Blue giant | A huge sun with nothing near it, thin icy rings and a cold blue nebula |
| White dwarf | A tiny, bright sun inside a glowing shell of gas, with little other colour |
| Black hole | No star. It starts almost dark, bends the light of everything behind it, and slowly surrounds itself with glowing plasma |

![The centre of each system](images/systems-close.jpg)

## Scale

Rocks, suns, orbits and rings share one scale at every zoom level. Nothing is enlarged to stay visible. Zoomed all the way out, rocks are fine grains and the orbits carry the picture; zooming in brings back the single days. Only the stars and the nebula stay fixed behind the system.

![The same 1,000 rocks at three zoom levels](images/zoom.jpg)

## Layout

The layout is a deterministic function from a slot number to a system, an orbit and a place on it. The [growth rule](#growth-rule) defines it exactly.

- A rock takes the next free slot when it is added and keeps it permanently.
- Slots follow the order of adding, not the date. Missed days therefore leave no holes, and back-dating does not move existing rocks.
- Orbits are ellipses with the sun at one focus. Each has its own stretch, direction and distance.
- Orbits come in groups of two to eight, separated by wide gaps, so black space remains however many rocks there are.
- Slots are spread unevenly: clusters, thin stretches and arcs that stay empty for good.
- Orbits and slots keep enough distance for two rocks of the largest size, since size can be edited later. Rocks never touch on their orbits, though a tilted view can show one passing in front of another.

Rings of smooth dust lie in the gaps and never cover rocks. A ring appears when the group inside it is complete. A system has exactly 1,000 slots, so its outermost group ends there, and in some systems the last rock brings the last ring.

The black hole has no rings. Instead, one continuous sheet of plasma lies in the plane of the orbits, always beneath the rocks, hottest at the centre and brighter on one side. Every rock feeds it: it starts at nothing, so the first rocks orbit in the dark, and it reaches its full size and brightness with the last one.

![The black hole at 1, 78, 250, 500, 750 and 1,000 rocks](images/plasma.jpg)

![The first rock, 30 rocks, and the first ring at 236 rocks](images/growth.jpg)

## Growth rule

These are the steps and numbers behind the layout. `makeOrbits`, `spreadPlaces`, `fillingOrder` and `angleAt` in the sky study's `engine.js` carry them out, and `systems.js` holds the values of each system. Distances are in world units, angles in radians. All chance comes from the study's `random(seed)`, a repeatable generator of numbers from 0 to 1, written *R* below; each *R* is the next number. Changing a formula, a seed or the order of the draws moves rocks that are already in the sky, so none of them may change once a system is in use.

**Sizes.** The largest rock has a radius of 33.3, counting its bumps. Orbits keep at least 80.5 (two such rocks and 14 to spare) between them, and places on one orbit 85.4.

**Orbits** are made from the inside out with one generator, seeded with `orbitSeed`.

1. Each group has a number of orbits, a stretch, a direction, a gap before it and a lean out of the common plane.
2. An orbit's eccentricity is the group's stretch plus (*R* − 0.5) × 0.07, and its direction the group's direction plus (*R* − 0.5) × 0.35. From the third group on, the factors are 0.04 and 0.2.
3. The distance it must keep from the previous orbit is the group's gap for the first orbit of a group, and 80.5 + 62 *R*² for the others.
4. Its semi-major axis starts at that of the previous orbit and grows in steps of 2 until the distance is kept in 72 evenly spaced directions from the sun. The very first orbit has the system's `first` as its semi-major axis.

**Places** are made for each orbit on its own, with a generator seeded with 100 × `slotSeed` + the orbit's number, counted from 0. An orbit is measured in 720 steps of equal angle, starting from angle 0.

1. The first draws set a density that varies around the orbit: two phases, two or three main clusters, and the middle and width of an arc that stays empty. In the first group nothing stays empty, and the width is not drawn.
2. The number of places is the orbit's length divided by 118, rounded down, times 0.8 to 1.1, rounded down again.
3. The places are spread evenly over the density, and each is shifted by up to 35% of a step. One that comes closer than 85.4 to the previous place moves on to that distance, and one that would land in the empty arc moves on to the first step behind it. Those that reach the end of the orbit, or come closer than 85.4 to the first place, are left out.
4. Each place is lifted by (*R* − 0.5) × 10 out of the orbit's plane.

**Slots** fill the orbits from the inside out. Within an orbit, the first rock takes the first place. Every following one takes the place farthest along the orbit from any rock already there, or the earlier place if two are equally far; differences below 0.000001 count as equal. A half-filled orbit is therefore balanced too. After 1,000 slots the system ends, in the middle of an orbit.

**Motion.** A rock starts at its place at time 0, the beginning of 1970 in UTC, and moves against the clock as seen from above. After *t* seconds it has covered *t* / *T* of its orbit's length, where *T* is 60 seconds times the orbit's semi-major axis divided by that of the innermost orbit.

For the yellow sun, the three inner groups are complete at 41, 236 and 776 rocks.

## View and motion

The view can be zoomed, panned and tilted, from almost level with the orbits to nearly top-down. Tilting is a gesture, not a setting; the [gestures](interface.md#looking-around) are listed with the interface.

The app opens on the whole current system, holds it for a moment, then glides in to the newest rock and stays with it until the view is moved. A tap skips the glide. Before the first rock, the sky shows the sun, the stars, the nebula and the faint line of the first orbit, with no glide.

Rocks move like a slow carousel: gently, but always visibly. The innermost orbit takes one minute, and the time grows in proportion to the size of the orbit (its semi-major axis), so an orbit ten times as large takes ten minutes. Each rock moves along its ellipse at a constant speed, so rocks on one orbit keep their distance and never catch up with each other. Positions are calculated, not simulated: a rock's position depends only on its slot and the current time. There is no gravity or collision physics.

When a rock is [placed](interface.md#new-day), its dotted outline fades and it starts moving with its orbit. The camera then slowly pulls back until the whole system is in view.

When the device asks for reduced motion, the rocks stand still, and fades replace the camera flights, including the opening glide.

## Style

Fake 3D: the orbits are seen at an angle, near rocks are larger and in front, and far ones pass behind the sun. The rocks themselves are flat 2D sprites that always face the viewer, so tilting never distorts a drawing.

- **Rocks** are plain flat fills without texture. The outline, drawn or ready-made, is the silhouette and has [sharp edges](product.md#drawing); the rocks in the sky study are still rounder. One soft shadow lies on the side away from the sun and covers at most about two thirds of the rock; a thin lit edge faces the sun.
- **Rock colours** are eight earthy tones: `#8a6a50`, `#b58a55`, `#7b8260`, `#c0a47e`, `#736a5f`, `#979d74`, `#9c6142`, `#d0bf9e`. Each system tints them slightly with its own light.
- **Space** is close to black, with dim white stars and a soft nebula that leaves large areas dark.
- **Orbit lines** are thin and faint.
- Nothing decorative may look like a rock. Every rock is a real day.

## Performance

An iPhone is the target, in Chrome and opened from the home screen, for frame rate as well as heat and battery. Only one system is shown at a time, so the reference load is 1,000 rocks.

The sky is drawn with WebGL 2:

- The outlines of all rocks are split into triangles and kept in one buffer, so that every rock is drawn in a single call.
- The script calculates for each frame where every rock is on screen, and passes that to the GPU in a small texture. The same numbers tell which rock was tapped. The GPU does the shading.
- The stars and the nebula are drawn once into an image, again only when the size of the screen changes.
- The depth buffer sorts out which rock is in front.

A throwaway prototype of this, with 1,000 unique shapes, the orbits, the sun and the nebula, ran on the owner's iPhone for three minutes at 780 × 1486 pixels, inside the Claude app. It held 59.8 frames per second from start to end with 0.1% late frames, and the script took 0.25 ms per frame. The phone did not get warm, and the battery level did not change within those minutes, which is too short to judge battery use. Opened directly in Chrome, it also held 60. Embedded in another site's page, iOS limited it to 30 until it was touched.

For what the prototype did not cover:

- Rings and plasma can be prepared as textures lying in the plane of the orbits, so that zooming and tilting only move them.
- The plasma's growth and the black hole's bending of light are applied while drawing. They need their own test before that system is built.

To keep battery use acceptable, the frame rate is capped at about 60 and nothing is drawn while the app is hidden. With reduced motion, the sky is only drawn again when something changes.

## Open questions

- How does a ring appear? The first one is due at 236 rocks.
