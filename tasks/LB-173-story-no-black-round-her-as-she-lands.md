---
id: LB-173
title: Story: no black round her as she lands
kind: bug
status: next
priority: P1
size: S
area: [ui]
depends: [LB-169]
owner:
created: 2026-12-26
done:
---
## Why

The owner, playing (2026-12-26): "when we are landing on the planet, for a bit of transitional moment, we see that there is like black background around ship when landing."

The cause is not known yet. To look at first: `Descent.paint` (`src/story/land/craft/descent.ts`) paints nothing for the world while its picture is not there (`sheet === null`), and `Picture.world` shows the ground only from 0.46 of the way, and only when the worker has laid it.

## Done when

- [ ] The black moment is caught first: every frame of a landing, with a world whose pictures are not made yet and with one that is ready, zoomed in on the ground before and not, a world with clouds, without air and one seen at the edge of the picture; the same for the way up and for a hop.
- [ ] On no frame is there black round her that is neither space nor night: the world's own picture stays, coarse if need be, until the finer one or the ground is there.
- [ ] A test fails when part of the world's disc is left unpainted on the way down or up.
- [ ] The landing takes no longer and costs no more a frame than today.

## Notes

Before LB-166, which flies over the same land. Pictures of the frames before and after go to the owner.
