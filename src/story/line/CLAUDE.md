# The line

A hook on a rope from the reel at his hip. Real motion decides, nothing here draws an arc: a taut rope turns speed into a round, a shorter one turns it faster, and whoever lets go flies straight on with what he has. This folder knows of no place; so far only `station/line/` uses it, the ground is to come. Beasts, guards and enemies are to hang on the same body.

- `swing.ts`: two ends with a mass (`Infinity` is fast) and the rope between them. Whoever moves the two asks `pull` before, for their speed, and `short` after, for their places; `gives` where something hard stood in the way. The reel stalls against a fast round, and then tires it (`ROPE.stall`, `ROPE.tires`), so that whoever draws comes in at last. It counts in x, y and z.
- `wrap.ts`: how the rope lies round corners, also one right beside the hook. Hull is never across it for long: with no way round the hook comes off (`WRAP.slipsS`). `rope.ts`: how it is seen, never what holds.
- `shot.ts`: flies, bites, holds, winds. It is ready again about a second after it held, later after a miss (`WINDS`); a press before that only clicks. It bites only while the key is down: let go in flight it comes home with the short wind. The same share shows in the reel on his hip and in the picture beside F (`Tells.gear.reel`), never as a number.

At a station: `rest()` only as he steps out; the flame and the drone use `stops()`, where the reel winds on at its own pace. Adrift, F is the line's (`rescues`) before it is the flame's. What stands beside F is what it does there (`station/line/tool.ts`); where that is nothing, `Tells.idle` takes it out of the line of keys. It answers no force of the gear table, so it stays out of the way on a belt's rock.

Tests: `tests/story-line.test.ts`, with twelve seeds of random presses, `tests/story-line-holds.test.ts` and `tests/story-line-keys.test.ts`.
