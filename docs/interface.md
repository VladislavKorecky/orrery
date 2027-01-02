# Interface

The sky is the picture, and the interface is a thin layer of the same dust on top of it. It borrows its colours from the system it is shown over, takes as little room as possible, and is hidden until asked for.

The prototype in [`design/interface-prototype`](../design/interface-prototype) shows the controls and an open day over the yellow sun, and holds the exact sizes, colours and timings. Serve the repository root with any static file server and open `/design/interface-prototype/`. It is a mock-up: the sky is a still picture, rocks cannot be tapped, "Find a day" always opens the same one, the other controls do nothing, and the hint appears on every visit.

![The sky at rest, the controls, and an old day](images/interface.jpg)

## Controls

- **At rest** the screen shows only the sky.
- **A short tap** on the sky shows the controls, and another hides them. Dragging looks around and leaves the controls as they are.
- **Tapping a rock** that is at least 12 px across on screen opens its day instead. It can be missed by a little: everything within 22 px of its middle counts, so the target is at least 44 px wide. Rocks move, so the place where the finger comes down decides. Zoomed out, where rocks are fine grains, every tap is for the controls.
- **While a day is open** or a rock is being added, tapping the sky does nothing. The word "Back" leads back, one step at a time.
- While the [opening glide](sky.md#view-and-motion) runs, a tap only skips it.

The controls are words in two rows at the bottom left: "New day" large, and below it "Find a day" and "Change system". Until those two exist, "More..." stands in their place. It will lead to settings, logging out and everything else without a place of its own, and for now only says that nothing is there yet. "New day" is the only way in to [adding a rock](product.md#adding-a-rock), whether it is placed as it comes or drawn by hand. There are no icons, buttons with outlines, or panels. Each word has a touch area at least 44 px high, whatever its size.

An open day shows the rock in its place in the sky, with the date, the note and "Edit" below it.

## Looking around

| | Touch | Mouse and trackpad | Keyboard |
|---|---|---|---|
| Move | Drag | Drag | Arrow keys |
| Zoom | Pinch | Scroll, or pinch on a trackpad | `+` and `-` |
| Show or hide the controls | Tap | Click | Enter |
| Open a day | Tap its rock | Click its rock | Space opens the rock closest to the middle |
| Go back | "Back" | "Back" | Escape |
| Tilt | Two fingers up or down together | Drag with Shift or the right button, or scroll with Shift | Shift with up and down |

Zooming and tilting happen around the place under the fingers or the pointer. After a quick drag the sky glides on for a moment.

## New day

The [new day study](../design/new-day-study) draws these screens over the yellow sun and holds the exact sizes and colours. Serve the repository root with any static file server and open `/design/new-day-study/`.

![The steps of adding a rock](images/new-day.jpg)

Controls here should look like a part of the sky, not like something laid on top of it. There are no sliders, palettes or text boxes, and nothing flashy.

1. **Place.** The camera flies to the rock's spot in orbit, where a dotted outline of the rock waits. The ready-made rock lies below it, and carrying it up into the outline adds it. Tapping the outline does the same, and the rock glides there by itself. Let go anywhere else, the rock returns below. The only words are "Make it yours", which can be tapped to change the rock first, or "Change it" if the rock is the owner's already. There is no date. "Back" leaves without adding anything.
2. **Shape.** The camera goes up to the empty place in the orbit until its dotted outline fills the middle, and the ready-made rock drops out of the picture. The owner draws the same kind of line, and the [cleaned-up](product.md#drawing) rock fills it. Drawing again replaces the rock. "Undo" appears once something is drawn, and goes back drawing by drawing until nothing is left.
3. **Colour.** The eight colours are dots on a small tilted ring around the rock. Tapping a dot or spinning the ring picks one.
4. **Size.** The ring stays while the other dots fade. The chosen dot now slides almost all the way round it, clockwise from the smallest at the back to the biggest. A small opening at the back keeps the ends apart, and pulling past an end stays there. The camera backs out until the rock has its true size beside its neighbours. The ring is always wider than the biggest rock.
5. **Note.** The ring fades. "Leave a note" stands under the rock, where the note of an old day is shown. On a phone the keyboard opens only when it is tapped; the rock and the text then move up to make room for it. On a computer, typing can start at once.
6. **Place** again, now with the owner's rock and the outline in its shape. There is no word any more, since the rock already is the owner's and can be edited later.

If the rock cannot be saved, it returns below its outline, and a small line says that it is kept on this device. "New day" then offers it again until it is saved, also after its day is over.

"Back" on the left and "Next" on the right stand in one row below every step; in the last one it reads "Done".

A rock that was changed is kept on the device from the first change on. If it is left without being placed, "New day" offers it again until the day is over. A ready-made rock that is left is gone.

If the day has gained another rock in the meantime, placing the rock or opening the day shows both. They float side by side with their notes, "Already there" on the left and "From this device" on the right, under the question "Which one stays?" Tapping one keeps it; "Back" puts the decision off. A ready-made rock holds nothing that could be lost, so the other rock simply opens.

Once the current day has its rock, "New day" in the controls reads "Today" and opens that rock like any old day.

## Editing

"Edit" below an open day lifts its rock out of the orbit, where the dotted outline stays behind. The same steps follow, starting from the rock as it is, and at the end it is carried back into its outline, which saves the change. "Back" from the first step puts the rock back as it was.

If the change cannot be saved, it is kept on the device, and "Edit" on that day goes on with it. If the rock was changed on another device in the meantime, both versions are shown to choose from, as with two rocks for one day.

The arrow keys choose the colour and the size. A shape cannot be drawn with the keyboard, but the step can be skipped.

## Login

The login shows the sun, the stars, the nebula and the first orbit, without any rocks. The sun is in the middle. Below the orbit is the field for the password, without a box. It shows the word "Password" until it is tapped, and again if it is left empty. What is typed appears as dots, and each character also lights up as a small point on the orbit. There is no logo or name. After the login the camera moves on to the whole system without a cut, and the rocks grow into their places. After a wrong password the lights go out, and a small line below the word says what happened. On a computer, typing can start right away.

<img src="images/login.jpg" alt="The login screen with seven characters typed" width="300">

## On a computer

The sky fills the whole window. The words keep their phone size and their places. Everything can also be reached and used with the keyboard.

## Icon

The [icon](../design/app-icon/icon.svg) is a cream rock with one flat golden shadow on a brown orbit, on a near-black ground. It is flat, without gradients or glow, and made to be recognised at small sizes.

<img src="../design/app-icon/icon.svg" alt="The app icon" width="120">

## Hint

Because nothing is visible at rest, two quiet lines explain the gestures: "Drag to look around" and "Tap for the controls". They appear on the first visit and after 14 days without one, and disappear at the first touch or after nine seconds. The wording is the same both times, since [absence stays silent](principles.md). Nothing appears when the sky is merely being watched.

## Haze

The words sit on a haze that keeps them readable.

- **Behind the controls** it spreads from the bottom left corner, low and wide. It reaches past the last word but stays clear of the system.
- **Behind an open day** it spreads from the same corner, only as far as the text needs, and never dims the day's rock.

While the camera is with a single rock, the sun burns down to an ember and the other rocks grow dark. Words stay readable wherever the sun happens to be, and the light returns on the way back. A note that is being written also has a soft dark patch right behind it.

The haze arrives first and the words follow one after another. When the device asks for reduced motion, they appear in place.

## Focus and selection

Nothing gets a frame. Whoever uses the Tab key sees the current word glow, until the pointer is used again. Only notes and fields can be selected, in cream instead of the blue of the browser.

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

- How do back-dating, searching and moving between systems look?
- Is weight 200 readable on a dim phone in a dark room?
