# The line

A hook on a rope from the reel at his hip. Real motion decides, nothing here draws an arc: a taut rope turns speed into a round, a shorter one turns it faster, and whoever lets go flies straight on with what he has. This folder knows of no place; `station/line/` and `land/line/` use it. Beasts, guards and enemies are to hang on the same body.

- `swing.ts`: two ends with a mass (`Infinity` is fast) and the rope between them. Whoever moves the two asks `pull` before, for their speed, and `short` after, for their places; `gives` where something hard stood in the way. The reel stalls against a fast round, and then tires it (`ROPE.stall`, `ROPE.tires`), so that whoever draws comes in at last. It counts in x, y and z.
- `wrap.ts`: how the rope lies round corners, also one right beside the hook. Hull is never across it for long: with no way round the hook comes off (`WRAP.slipsS`). `rope.ts`: how it is seen, never what holds.
- `shot.ts`: flies, bites, holds, winds. It is ready again about a second after it held, later after a miss (`WINDS`); a press before that only clicks. It bites only while the key is down: let go in flight it comes home with the short wind. The same share shows in the reel on his hip and in the picture beside F (`Tells.gear.reel`), never as a number. From near the reel is a part of the hero (`Pilot.reel`, `near/figure/hero.ts`); the small one of cells is for afar.

At a station: `rest()` only as he steps out; the flame and the drone use `stops()`, where the reel winds on at its own pace. Adrift, F is the line's (`rescues`) before it is the flame's. What stands beside F is what it does there (`station/line/tool.ts`); where that is nothing, `Tells.idle` takes it out of the line of keys. It answers no force of the gear table, so it stays out of the way on a belt's rock.

On the ground (`land/line/`), seen from above aslant, with a height over the sea:
- `ride.ts` is him on the rope and after it, one body: roped, flying, skidding. What holds him counts `RIDE.hangs` over its foot, so that he swings clear of the land; both less on a short rope. A flat fast fall into water skips, a steep or slow one ends in it. `Ends` says how; `groundLine.ts` then puts him where he can walk away, never in water, a wall or the cleft.
- `aim.ts`: one ring, on what F would take. What he looks at wins over what is near (`AIM.by`, `AIM.even`); the far shore of water or a cleft is found by rays.
- `haul.ts` and `heavy/`: what is loose comes to him or slides behind him by its weight (`MASS`); small things come into his hands. A find on the rope is still the ground's: it is taken only in his hands (`Loose.drop`). `souls.ts`: one may tread water when she comes to a ground (`settle.ts`), nobody is put there later; he is drawn out or paddles home; one on land is spun round and minds it, never harmed.
- F is the line's while it is in his hand; then only a seam by him or what falls on him goes before it (`toolTaken`). Something is always in hand (`Gear.chosen`): what he finds goes there, and it stays over worlds, sleep, stations and a load. A load is laid down for the shot, a ball of water is kept.
- `frees()`: map, hidden page, ground made anew; he flies on, and what was on the rope is free. `clear()`: he boards or leaves.
- `springs.hung` (`leap/`) tells the camera what he hangs on, or at rope speed he leaves the picture.
- `find/`: the line lies near the first landing until he owns one, from there or from a station; never twice.

Tests: `tests/story-line.test.ts`, with twelve seeds of random presses, `tests/story-line-holds.test.ts`, `tests/story-line-keys.test.ts`; on the ground `tests/story-ground-line.test.ts` and `tests/story-line-living.test.ts`.
