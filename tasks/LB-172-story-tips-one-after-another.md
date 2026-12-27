---
id: LB-172
title: Story: tips one after another, and smoke that is a real village's
kind: task
status: done
priority: P0
size: M
area: [ui]
depends: [LB-169]
owner: claude
created: 2026-12-26
done: 2026-12-27
---
## Why

The owner, playing (2026-12-26, with a picture): "we have over a lot of tips... it should be more sequential, and depending on context... we need to make some roadmap of tips we show to user in sequential order, because now tips show that he can scan anything, he can take a water and so on, and it overloads him." And: "there is some camp track, displayed near the village, and it doesn't show a real camp, it just sticks near the village, and it really looks strange."

Today any deed that is possible may speak: a hint waits only for its own act to be new, not for its turn, and the line above names every key of the place at once. The "camp" is the sign of a village out of sight (`src/story/village/afar.ts`): a plume of one fixed size, set 88 cells under the top of the picture, so it stands on bare ground, and also beside a village whose houses are in the picture while its hearth is not.

## Done when

- [x] **One tip at a time.** A moving picture or nothing; while it shows, nothing else asks for attention. The next comes only after the last was done or has rested, and never while he is busy with something.
- [x] **A road of tips**, one list in one file. A step waits for those before it:
  1. fly (W, A/D) 2. land (E) 3. walk 4. pick a thing up (E) 5. bring it home and mend her with the tool (F) 6. board (E) and rise 7. scan (Q) 8. sleep (Space) 9. a village: give (E) 10. leap 11. dock at a station (E), step out 12. the whole system (wheel), then the map (M) and the leap to a star. The rest (glove, rivers, ore, relay) comes when he first stands before it and the road is behind him that far.
- [x] **Need goes first.** What is urgent (air low: water; fuel low; danger) may break in, alone, and the road goes on after it.
- [x] A step done unasked counts as learned. Known deeds have no moving picture again: the ring and its one key by the thing are enough.
- [x] The line above shows three keys at most: those that serve right here. All keys are found in one place when he asks.
- [x] A new player is followed from the start for ten minutes: the tips seen, written down with their times, are never two at once and follow the road.
- [x] **Smoke is a real village's.** It rises from the hearth itself, in the land's own measure, and grows with the zoom. Nothing is painted on ground where nobody lives. No sign while any house of a village is in the picture. For one out of sight a small mark at the very edge of the picture shows the way, once he can fly low (LB-166).
- [x] No tip speaks of a click unless the mouse is switched on (LB-169).

## Notes

Next after the keys land. The road replaces `AFTER` and the order of `cues()` as what decides (`src/story/hints/hints.ts`, `hints.constants.ts`, `echo/joins.ts`).
