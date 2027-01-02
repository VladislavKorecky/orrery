# Product

## The rock

One day is one rock. A rock has:

| Property | Meaning |
|---|---|
| Date | The day it stands for; at most one rock per date |
| Shape | Drawn by hand, or generated at random |
| Size | A continuous scale from tiny to big: how the day went |
| Colour | One of a small, fixed palette; the owner decides what it means, if anything |
| Note | Optional text |
| Slot | Its permanent place in the sky (see [Sky](sky.md#layout)) |

**A day ends at 04:00** on the clock of the device adding the rock, also when travelling. A rock added at 00:40 belongs to the evening before. The date is set at the moment of adding, and later retries keep it. The app never recalculates it, but it can be changed by hand.

## Adding a rock

There is one path. It opens with a finished rock: small, with a random shape, a random palette colour and no note.

- **Place it** as it is, by carrying it to its spot in orbit or tapping that spot, without deciding anything.
- **Or make it your own** first, one step at a time: draw the shape, pick a colour, set the size, write a note. Every step can be skipped.

The rock is saved when it is placed. A rock placed as it was is a complete rock, and can be given a drawn shape, another size or a note later.

If the current day already has a rock, the app opens that rock, which can be edited, instead of adding another.

If saving a new rock or an edit fails, the unsaved work stays on the device and can be retried, so a drawing or note is never lost to a dropped connection. If the date has gained a rock or the rock has changed in the meantime, the app shows both versions and asks which to keep. The chosen content goes into the existing rock, which keeps its slot.

The most recently added rock can be undone until the next 04:00 after it was added, even if it has been edited, which frees its date and slot. The undo option disappears early if another rock is added. After that, rocks can be edited but not deleted. Undoing will have its place behind "More..." in the [controls](interface.md#controls); until then, a rock that was added by mistake can be edited.

## Drawing

A drawing is one closed outline, which becomes a solid rock. Open lines and holes are not possible: if the ends of the line do not meet, they are joined.

The drawn line is cleaned up as soon as it is finished:

1. Its ends are joined by bending the last part towards the start.
2. The tremor of the hand is smoothed out.
3. Only the points that define the shape are kept, about ten for a simple one.
4. The points are connected with straight edges and slightly softened corners, like a cut stone. Circles become many-sided too.

A line that crosses itself becomes the outer edge of everything it surrounds, without holes. A single stroke becomes a long thin stone. A mere touch is ignored.

Ready-made rocks have the same sharp edges, so that both kinds look like one family.

## Editing and back-dating

The shape, colour, size, note and date of an existing rock can be edited; the date can move to any past or current day without a rock, and a move to a taken date is refused. A rock can also be added for a past date. This covers evenings without a phone, a connection or the energy to log. It is a normal feature but not the main path, so it should be easy to find without competing with adding today's rock.

Back-dated rocks look like any other rock.

## Revisiting

Tapping a rock that is large enough on screen shows its shape, date and note (see [Interface](interface.md#controls)). Because rocks are not labelled in the sky, this works as a glimpse of a random past day.

Finding a specific date is a secondary need, served by search. It covers dates and note text.
