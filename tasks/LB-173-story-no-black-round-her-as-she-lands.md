---
id: LB-173
title: Story: no black round her as she lands
kind: bug
status: done
priority: P1
size: S
area: [ui]
depends: [LB-169]
owner: claude
created: 2026-12-26
done: 2026-12-27
---
## Why

The owner, playing (2026-12-26): "when we are landing on the planet, for a bit of transitional moment, we see that there is like black background around ship when landing."

The cause (2026-12-27, found from the owner's picture of a dark square turned with her): seen from straight above she has no thickness, and in `there` (`src/story/land/view/ship/hull.ts`) the height of an empty place, -1 times 0, was not below 0, so all of her table counted as her hull and was painted dark. It ended once she began to lean.

## Done when

- [x] The dark square is caught: `tests/story-lander-flat.test.ts` fails on the old code.
- [x] From straight above she is her own shape, whichever way she turns and however large she is.

## Notes

Before LB-166, which flies over the same land. The speed was not measured: the change is one comparison in place of another.

The first guess, the world's disc left unpainted while its picture is not there, was not looked into: the owner's picture shows the square and the world whole behind it.
