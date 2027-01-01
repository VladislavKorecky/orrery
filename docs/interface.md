# Interface

The sky is the picture, and the interface is a thin layer of the same dust on top of it. It borrows its colours from the system it is shown over, takes as little room as possible, and is hidden until asked for.

The prototype in [`design/interface-prototype`](../design/interface-prototype) shows the controls and an open day over the yellow sun, and holds the exact sizes, colours and timings. Serve the repository root with any static file server and open `/design/interface-prototype/`. It is a mock-up: the sky is a still picture, rocks cannot be tapped, "Find a day" always opens the same one, the other controls do nothing, and the hint appears on every visit.

![The sky at rest, the controls, and an old day](images/interface.jpg)

## Controls

- **At rest** the screen shows only the sky.
- **A short tap** on the sky shows the controls, and another hides them. Dragging looks around and leaves the controls as they are.
- **Tapping a rock** that is drawn large enough to hit opens its day instead. Zoomed out, where rocks are fine grains, every tap is for the controls.
- **Tapping the sky** while a day is open closes it and returns to the sky.
- While the [opening glide](sky.md#view-and-motion) runs, a tap only skips it.

The controls are words in two rows at the bottom left: "New day" large, and below it "Find a day" and "Change system". "New day" is the only way in to [adding a rock](product.md#adding-a-rock), whether it is confirmed as it comes or drawn by hand. There are no icons, buttons with outlines, or panels. Each word has a touch area at least 44 px high, whatever its size.

An open day shows the rock in its place in the sky, with the date, the note and "Edit" below it.

## Hint

Because nothing is visible at rest, two quiet lines explain the gestures: "Drag to look around" and "Tap for the controls". They appear on the first visit and after 14 days without one, and disappear at the first touch or after nine seconds. The wording is the same both times, since [absence stays silent](principles.md). Nothing appears when the sky is merely being watched.

## Haze

The words sit on a haze that keeps them readable.

- **Behind the controls** it spreads from the bottom left corner, low and wide. It reaches past the last word but stays clear of the system.
- **Behind an open day** it rises from the whole bottom edge, high enough for a long note, and never dims the day's rock.

The haze arrives first and the words follow one after another. When the device asks for reduced motion, they appear in place.

## Tints

Each system lends the interface its own colours: the haze uses the two main colours of its nebula, and the words a pale tint that suits them.

| System | Haze, main | Haze, second | Main words and notes | Small words |
|---|---|---|---|---|
| Yellow sun | `#423729` | `#33382c` | `#ebe4d4` | `#c1b69c` |
| Red dwarf | `#462b23` | `#352624` | `#edded7` | `#c3a89e` |
| Blue giant | `#22394a` | `#2c3346` | `#dee6ed` | `#a3b3c3` |
| White dwarf | `#233a3a` | `#38303a` | `#e2e9e6` | `#aabbb8` |
| Black hole | `#46301f` | `#2b2d33` | `#ede3d5` | `#c2ae9a` |

![The controls over each system](images/interface-tints.jpg)

## Lettering

Two typefaces, both thin (weight 200) and both with Czech characters:

- **Josefin Sans** for controls, dates, titles and the hint.
- **Work Sans** for notes. Josefin's lowercase is too small for comfortable reading in longer texts.

On a phone 390 px wide, "New day" is 30 px, and the small words, dates, notes and the hint are 16 px. The app serves the font files itself instead of loading them from another company's server.

## Open questions

- What happens after "New day": how the finished rock is shown, confirmed or changed, how it is undone, and what a day that already has a rock looks like?
- How do back-dating, searching and moving between systems look?
- How do the sizes and the layout change on a desktop screen, and how are the controls reached with a keyboard or a screen reader?
- Is weight 200 readable on a dim phone in a dark room?
- How large must a rock be on screen to count as hittable?
