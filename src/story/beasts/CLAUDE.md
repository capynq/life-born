# Beasts

Living things on worlds with life. Nothing tells of them: no name, no word, no bar. What one is like is seen from what it does.

## What must stay true

- All comes from seeds: the world's (`planetSeed`) gives its one to three kinds, the spot gives where its herds live and how many they are, each beast has its own `Draws`. No clock, no `Math.random`.
- They follow the sim's own facts: none where the ground does not bear life (`ground.bears`), none in the air of a dead world.
- A beast goes only where it looks, so it turns first, and its feet do not slip: `pose.phase` runs with the way it goes, one stride for so many cells of its leg (`STRIDE`).
- One that stands turns side-on (`Beast.aside`, `STANDS`): seen from behind a beast is a lump. Keep that in whatever makes it stand still.
- Herds live in the open: `place.ts` weighs how much lies under leaves round about, and `Herd.lawn` pulls a beast's own place in from under a tree. A herd in a wood is hidden by dithered tree-tops.

## How it hangs together

- `beasts.ts` owns the herds of the ground he is on; `company.ts` is who else is there. `land/settle.ts` brings them (`arrive`, `rebuilt`, `leave`), `landScene` steps them, `land/view/picture.ts` puts them among all that stands (`standing`) and lays their light over it (`glow`).
- `body/`: `kinds.ts` makes a `Kind` from a seed and a plan (`PLANS` in `kinds.constants.ts`: measures as spans), `beastBody.ts` poses it with a `Puppet`, the folk's and the hero's own way of drawing, so light, inks and outline are theirs. `head.ts`, `horns.ts`, `tail.ts`, `coat.ts` are its parts. All measures are cells of a grown one; `SIZE` scales every kind at once. Look at a new plan beside the hero and a villager before you keep it.
- `herd/`: `herd.ts` is the mind of all of them: where they are (`place`, `drinks`), what they run from (`flight`), how long they stay away. `beast.ts` is one body: turn, pace, pose. `fright.ts` weighs what comes near (`dreadOf`: 1 and more sends them off), `footing.ts` is where they can go, `place.ts` where they live.
- `paint/`: `paintBeast.ts` keeps the last drawing of each, in cells from afar and in points from near, and draws anew only the few that have moved most since they were drawn (`turnsOf`, `TURN`, `STIRS`): a drawing near costs half a millisecond, laying it down a fiftieth of that. A zoom step makes all of them stale at once: at most `TURNS.most` are drawn anew in a frame, `TURNS.one` at the nearest, and the others show their last points stretched (`NearScreen.stretch`), or the print where they have none. `print.ts` keeps the drawing in cells rounded off. `shade.ts` throws its shadow along the ground from its own limbs.

## Where he meets them

His first star is chosen so that his first sleep greens its world (`CRADLE.sleep`), so he wakes to the first herds: `Beasts.rebuilt` brings them when life has come and takes them when it is gone. `&beasts` in the address (dev only, `devBeasts.ts`) has life on land from the start.

## Fright

`WARY`: from `sees` they lift their heads and look at him, from `flees` they run; one who runs is minded sooner, one who stands still later and, in time, less (`used`). The nearest starts first, the others within half a second. They run from where the fright was, held together by `escape` (`herd/ways.ts`), go round what they cannot cross (`wayRound`), stop when it is far enough, look back, stay away for `FRIGHT.away` seconds and walk home as one, unless he still stands there. `scare(from)` is the way in for whatever else frightens them.

## What he can do to them

`Dealings` (`dealings.ts`) holds it all; `landScene` steps it after the beasts and asks it for his keys first (`rides`). Nothing here is told: what a beast thinks of him is seen from how near it comes.

- Whatever leads a beast for a while is one `Led` (`Beast.led`): food, his line, a push, a visit, a saddle. Its `step` says when it is over. There is one at a time, and who sets a new one ends the old one by that; so ask `who.led === mine` before you touch a beast again.
- `Beast.fed` is all the taming there is: food eaten (`tools/feeding.ts`) and being tired out on the line (`tools/rope.ts`; again only once its breath is back, `ROPE.rested`) add one, his push takes one, at `needs` it is `tame`. It then stays when the others run, comes to him (`friends.ts`), and lets him up.
- `tools/answers.ts` is the answerer: a push throws one down (`blown.ts`), heat burns and kills, water calms and heals. A new force gets its line there.
- Over the end of a ground in low flight (LB-166) a herd goes along with its beasts, roads, trails and prints (`herd/moved.ts`): it is told by the spot it was born at and its number there. One left behind waits in `herd/wilds.ts`, tame ones too, and new ones are sought beyond the picture only, some rounds a frame (`seekHerds`). Nobody rides over an end: `FOOTING.rim` bars beasts as it does him.
- The ground remembers by numbers among its finds (`kept.ts`, `KEPT.idOf`: world-wide, by that spot, `BEASTLY` and up): who is dead, how often each was fed, which fruit was taken. Fruit grows by each herd (`gourds.ts`) and again only when `GOURDS.ripens` years went by (`Finds.ripens`), asleep or away; ground made anew grows nothing back, and there are never two of one number.
- `ride/riding.ts`: on its back the pilot has no legs of his own (`pilot.sits`): `sits` sets him on `BeastBody.seat` each step, after the beast has moved. Its pace is its own `run` times `RIDES.much`, a leap goes over what it will not walk into if it lands on firm ground. Thrown off where he cannot stand, he swims. E is for a beast only when nothing else is there for it, or where he looks at the beast plainly (`hands/press/reach.ts`, `LOOKS`): one that follows him always stands within reach.
- `hints/`: while he sits, the only keys told are Space and E, each by its film, and only until he has used them (`astride` in `cue.ts`).

`tests/story-taming.test.ts` over `tests/helpers/storyBeasts.ts`: he among one herd, with the line on his belt.

## Where they can go

- `Land` (`footing.ts`) is all that bars them: ground, houses, his ship, the old one. `stands` is asked when one is placed and before every step; `isOpen` walks a line cell by cell. Whatever puts a beast somewhere asks both.
- No straight line home: `Trails` (`trail.ts`) looks for a way (`land/way`), one search at a time for all herds. A herd sets out only when it knows one (`Herd.road`), a lone one joins that road or asks for its own; where there is none the herd lives on where it is (`settles`).
- `wayRound` keeps to one side of a thing till it is past (`Beast.round`), and a turn has weight (`MOVES.swings`): without both they shake.
- One where none can be, in deep water or under a ship, makes for the nearest good ground (`saves`). One shut in on a nook of the shore looks for a way out over a few cells only (`Beast.shut`, `ROUND.close`). Do not let it leap off a ledge instead: that parts a herd for good, as no way leads back up.
- When the ground is made anew (`Beasts.rebuilt`) only one whose place is gone is put elsewhere; all let go of their ways, and within `TURNS_S` each finds something else to do (`Herd.renews`).

`tests/story-beasts-ways.test.ts` holds all of this over many grounds.

## Speed

Every herd steps with the frame, seen or not, so that how it lives never hangs on where he looks; one farther off than `AFAR` stirs up no dust. A step of a whole ground's herds is some 0.01 ms; what costs is the drawing.
