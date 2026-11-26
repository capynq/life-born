---
id: LB-47
title: News for a galaxy in decline never fires
kind: bug
status: dropped
priority: P3
size: S
area: [story, feed]
depends: []
owner:
created: 2026-11-21
done:
---
## Why

A galaxy in decline gets no news row: deaths reach only about 15%, so the rule has not fired by 17 Gyr.

## Done when

- The half-dead rule fires for a declining galaxy before the end, or it is dropped and the decision is written here.

## Notes

- Source: woolly plan, E2b hand-back ("per-galaxy news dropped; half-dead news doesn't fire by 17 Gyr").
- 2026-11-26 ui26: measured headless (createGameRegion, lambda, seed 1, 4 gravity threads, births and deaths from the sim's starBorn and starDied events, as the page counts them): deaths over births is 0.07 at 2.8 Gyr, 0.17 at 5.6, 0.25 at 11.1, 0.30 at 17.4 and 0.32 at 21.5 Gyr (3,715 born, 1,185 dead), still rising about 0.4 points per Gyr and slowing; half would come past 60 Gyr or never. The rule is dropped: the universe beats (lastStar, halfWorlds, lastWorld) and the per-galaxy beats (LB-92) already say the decline. Removed `checkHalfDead`, the `deaths` and `halfDeadSaid` counters (old saves carry them, ignored), `HALF_DEAD_MIN_BORN`, the `halfDead` message, pin and calendar title; `tickTip` shows a restored row's own text if its pin is gone. Tests: late-story (no half-dead log or toast past half), late-resume (old state restores, extra keys not written back), calendar.
