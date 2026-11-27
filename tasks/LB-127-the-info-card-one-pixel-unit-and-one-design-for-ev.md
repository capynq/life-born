---
id: LB-127
title: The info card: one pixel unit and one design for every picture
kind: task
status: doing
priority: P1
size: M
area: [ui]
depends: []
owner: claude
created: 2026-11-27
done:
---
## Why

The owner (2026-11-27): "make sure all the ui in the body info card is designed consistent and in the same high enough resolution". An inventory of the card found one art pixel shown at anything from 1.00 to 5.14 CSS px on the same card, many of them fractions and some stretched unevenly: portraits and strip slots at 3.00, the orbit band at 3.15, the 9x9 icons at 14, 16, 18, 22, 24, 27 and 30 px by selector and state, the 7x8 civ emblem stretched to 36x36, sparklines at 1.00. The portraits and strip ignore the UI scale setting (an inline size beats the stylesheet). Style differs too: the planet portrait is boxed and the star is not, some pictures are dithered and some are smooth gradients, borders are 1 or 2 px with ad hoc colours, and ladder state is shown by icon size.

## Done when

- Every picture on the card shows its art at one whole number of CSS px per art pixel (2 at UI scale 1), with square pixels, sized from one constant; a test fails on a hand-typed size or a fractional ratio.
- Procedural pictures are re-rendered with more art pixels (portraits about 72, strip slots about 21, a larger emblem), and gain real detail.
- One portrait treatment, one rendering style, border tokens, one icon row layout and one ladder language across every kind and tab; the card scales as a whole at UI scales 1.25 and 1.5.
- The hand row's layout and state defects from the browser pass (LB-8 note of 2026-11-27) are fixed.
- Judged on real screenshots of every kind and tab; the `[?]` guide pictures are re-shot afterwards.

## Notes

- 2026-11-27 builder card1 started (page only). It first makes a contact sheet of the card at units 1, 2 and 3 to confirm the pick of 2. The share bar for the galaxy card (LB-124 polish) lands from another builder in its own module; the guide fix round and re-shoot follow both.
