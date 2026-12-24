---
id: LB-140
title: Galaxies up close: a body of light instead of a line
kind: task
status: review
priority: P1
size: M
area: []
depends: []
owner: claude
created: 2026-12-23
done:
---
## Why

Owner, with a screenshot of a galaxy zoomed in: "can we improve this kind of natural view render of galaxy borders and halos after zoom in to it?" Today the painted galaxy is gone at that zoom: big stars stay on black, with a hard one-pixel blue line round them and a blue glow that starts at the line and goes outwards.

## Done when

- Up close the galaxy keeps a dim body behind its stars: the same arms, dust lanes and core as from afar, as soft gas and faint star points that grow with the zoom and fade out on entering a system. Real stars stay the brightest thing.
- No line and no outside glow. A pointed or selected galaxy's own light brightens and thins out softly past its edge to its reach; stars that are not its members dim a little.
- Clicking a galaxy, its label's place and the count of stars outside work as before.
- Page only: no sim, golden or save change. The crowded map costs at most 1 ms a frame more (7.1 ms median, 9.9 ms p95 before).
- Before and after pictures and a zoom film are shown to the owner.

## Notes

- 2026-12-23 The owner chose the dim body (over rich, bright clouds or star points only) and "no line, the galaxy lights up" (over a dotted edge or a better line). Plan approved; it starts once today's small fixes are committed.
- 2026-12-24 Built. A settled galaxy's light comes from its painted form; where its real stars lie elsewhere (young, or two that meet) it follows the stars and moves over in time. Arms are haze only up close, because no real stars stand on them. The faint points are single pixels no brighter than navy and keep two pixels clear of anything real. The outline and the reader rest inside a system.
- 2026-12-24 After review: with Nebulae off a lit galaxy has a soft mark of its own; both forms of a meeting pair light up; one that comes back on screen is right at once; young galaxies about half as bright and gathered to the middle, old round ones dense and warm there and thin outside.
