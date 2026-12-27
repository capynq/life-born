# The hunters

The first who are after him. They come out at dusk, go after him, a herd or a village, and sleep by a den he can find by day. Nothing names them and nothing counts them.

## What must stay true

- One knows it before it comes. Eyes in the dark (`paint/eyes.ts`), grass that moves (`paint/grass.ts`), prints, a herd that draws together (`Pack.threats`), then a crouch of `LEAP.winds` seconds over a place it has chosen already. It flies to that place whatever he does meanwhile, so a step aside is always enough.
- Never at once: not in the first `STALK.out` seconds he is out, not in the first `STALK.least` of a hunt, not while he lies or sits, not where a flame, a mount or a friend is by him (`Stalk.may`). After a leap that caught him they go home and stay in for `NIGHTS.caught` nights, so two never chain him down.
- No evening before he has something that answers them, under a dead sun, or where neither a pack nor a people is (`Hunters.dims`). No hunt begins while she is aloft, and none for him while he is aboard (`waits` in `ways/plan.ts`). About a quarter of the worlds have none (`LOTS.some`), and some nights they stay in (`NIGHTS.none`).
- `ways/caught.ts` is the one place for what a leap does to him. The mark it leaves, and where he wakes when it was one too many, are in `hurt/` (`hurt/CLAUDE.md`).
- They have no life to lose. All that answers them takes `pluck` (`PLUCK`); at 0 they give it up. No gore: what they bring down lies in the grass.
- Kin of the world's own beasts (`kin.ts`): the colours of the first herd gone dark, the build of a cat or a hound, long and low. Drawn by the same `Beast` and the same sheets, through `beasts.strays`.
- By `hash` of world, spot and night only.
- Calm eyes: the evening comes and goes over half a minute, eyes glow and never blink fast. One turned away shows none, but a dim glint while it creeps or winds up (`SHINE.glints`). What stands before one hides its eyes (`paint/sight.ts`: the ink there is another once that is painted).
- Nothing is paid by day or where there are neither hunters nor homes: `Hunters.step` returns first, and the evening's pass is not laid.

## How it hangs together

- `hunters.ts` wires it and holds the hunt of this night. `Field` (`ways/field.ts`) is all they see in one frame: him, what holds them off (`bars`), herds, homes.
- `evening/evening.ts` is the clock of each world: it runs on while he is away and by his flight, so a landing may be by night; the first landing of all is by day, and sleep makes it day. `evening/paintEvening.ts` lays the dark over the finished picture and lets the lamps of `evening/lamps.ts` through: row by row, only in the stretches they reach, one light for four cells and a ragged edge for each.
- `ways/plan.ts` draws by lot what they go after. A hunt (`Hunt`) steps all of the pack and says when it is over: `ways/stalk.ts` (him), `ways/raid.ts` (a herd), `ways/prowl.ts` (a village). `ways/leap.ts` is one leap. `ways/sneak.ts` holds the three ways they move: `sneaks`, `stares`, `slips`.
- `ways/home.ts`: by the den, on the way back, and the one that goes with him. `ways/den.ts` finds the den: in the `CORE` of the ground, clear of all that lies about, and on land they can leave (`reach.ts`), or there is none.
- `ways/watch.ts`: a village by night. Two stay by the fire with a brand and go to meet what comes, the others go in through `danger/fear/indoors.ts`. It runs in every night of a world that has hunters, also on a ground without a den.
- `dens.ts`: whose pack is where. Over the end of a ground those of the one before are `parting`: they go home as long as they are seen and then wait there. A pack keeps its den and what he fed it for as long as he stays on the world.
- `tools/`: `answers.ts` (push, heat, water, shock, through the answerers), `rope.ts` (the line: drawn a little way it braces itself and tears loose with a snap, never to his feet), `food.ts` (what he lays down). The torch answers by its flame, also in the open: F by dusk or night with no seam in reach (`hands/weld/flare.ts`). Fed on `FED.needs` nights, however often in each, the first of a pack goes with him; if he strikes it, it goes wild again. The world remembers by the numbers of `KEPT` through `beasts/tools/kept.ts`, no new saved field.
- Whoever strikes one that goes round a village has its thanks: the deed `saved`, once a night.
- `dodged` and `Rod.blew` stay until the cues have counted them: the page runs two steps in a frame.
- `hints/`: the one tip, `aside`: a film and the way key that takes him across its path, where he can walk (`floor.line`). After `ASIDE.learns` times only the key, after `ASIDE.knows` nothing.

## To look at it

`&dusk` in the address (dev only) brings the first evening after some seconds and gives every world hunters. A ground without a place for a den still has none: seeds 3 and 7 land on such a one, seed 11 has one.

Not kept over a reload: the hour, the night, where they are.

`tests/story-hunters.test.ts` (their nights and the leap), `tests/story-hunters-answers.test.ts` (what answers them), `tests/story-hunters-ways.test.ts` (home, water, who is after whom), `tests/story-hunters-eyes.test.ts` (eyes, rings, the film), all over `tests/helpers/storyHunters.ts`; `tests/story-hunters-lands.test.ts` on real grounds: a village, the end of a ground, the tip; `tests/story-evening.test.ts`.
