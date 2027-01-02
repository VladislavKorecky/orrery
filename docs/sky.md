# Sky

The sky study in [`design/sky-study`](../design/sky-study) draws everything described here and holds the exact colours, sizes and formulas. It needs a browser with canvas filter support, such as Chrome or Firefox; without it, the dust rings look hard-edged. Serve the repository root with any static file server and open `/design/sky-study/?sheet=systems`. The other sheets are `close`, `growth`, `zoom` and `plasma`.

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

The layout is a deterministic function from a slot number to a system, an orbit and a place on it.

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

## View and motion

The view can be zoomed, panned and tilted, from almost level with the orbits to nearly top-down. Tilting is a gesture, not a setting.

The app opens on the whole current system, holds it for a moment, then glides in to the newest rock. A tap skips the glide. Before the first rock, the sky shows the sun, the stars, the nebula and the faint line of the first orbit, with no glide.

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
- The script calculates the positions for each frame and passes them to the GPU in a small texture. The GPU does the projection and the shading.
- The depth buffer sorts out which rock is in front.

A throwaway prototype of this, with 1,000 unique shapes, the orbits, the sun and the nebula, ran on the owner's iPhone for three minutes at 780 × 1486 pixels, inside the Claude app. It held 59.8 frames per second from start to end with 0.1% late frames, and the script took 0.25 ms per frame. The phone did not get warm, and the battery level did not change within those minutes, which is too short to judge battery use. Opened directly in Chrome, it also held 60. Embedded in another site's page, iOS limited it to 30 until it was touched.

For what the prototype did not cover:

- The nebula is expensive to generate but can be prepared once as an image. Rings and plasma can be prepared as textures lying in the plane of the orbits, so that zooming and tilting only move them.
- The plasma's growth and the black hole's bending of light are applied while drawing. They need their own test before that system is built.
- Capping the frame rate and pausing while the app is hidden keep battery use acceptable.

## Open questions

- How does a ring appear? The first one is due at 236 rocks.
