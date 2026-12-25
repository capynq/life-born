# Gear: tools and weapons for the pilot and the ship (Story)

Owner, 2026-12-25: "set foundation already for main hero upgradable, different tools and weapons, and ship tools and weapons for different purposes, let's do this really big sided. So explore mode is about view on universe and civs from up above, and story is about lower level." Read by an independent reviewer the same evening; **"Settled after the review" below wins over the rest**, which is the road. Nothing here is built yet unless it says so.

## The one idea

**A tool and a weapon are the same thing pointed at something else.** A torch welds a hull, melts ice, lights a dry wood and drives off a beast. So there is no list of weapons and no list of tools: there is **gear**, and gear does one of a few **acts** to whatever is in front of it. Everything in the world answers acts in its own way. Ten pieces of gear and ten kinds of things give a hundred outcomes, most of which nobody scripted.

| Act | On ground and water | On living things | On machines, ships, rocks |
| --- | --- | --- | --- |
| **heat** | ice melts and runs, dry wood burns, sand turns to glass | warms the cold, burns, drives beasts off | welds a hurt part, melts one that is hit too long |
| **cut** | opens a seam, fells a tree | wounds | cuts a plate, a door, a rock along its seam |
| **push** | throws dust, moves a boulder, dams a stream | knocks over, never kills by itself | turns a falling rock, shoves a ship |
| **pull** | drags a lump, swings him over a cleft | brings someone out of the water | tows ice, holds a drifting piece, hangs on |
| **water** | fills, puts fire out, freezes in the cold | gives drink, floods | cools what is hot |
| **grow** | seeds ground, holds a slope | heals | nothing |
| **shock** | nothing | stuns | wakes a dead machine, stops a live one |
| **ward** | keeps rain, heat, stones off a place | keeps safe | holds against a hit |

An act has a kind, a place, a direction, a reach, a strength and who did it. **Who did it matters:** peoples remember, and what a careless act breaks stays broken.

## Where gear sits

Always seen on the body. No bag, no menu, no numbers.

- **Pilot:** *hand* (what he uses now), *belt* (up to three more), *back* (one large thing), *boots* (the hoops are the first), *helmet* (the glass is the first).
- **Ship:** *nose* (the eye is there), *belly* (what she drops or throws down), *sides* (left and right, a pair), *heart* (engine and jump), *skin*.

One thing a place. To change a thing one takes it off by hand at the ship and puts the other on; what is not worn hangs in her open hatch, seen.

## Using it

- A small row of drawn things at the foot of the picture: what he wears. `1` to `4` or a click takes one in hand; again puts it away.
- With empty hands the mouse works as today: a click goes, takes, gives. With a thing in hand the left button **uses it towards the pointer** as long as it is held, and the keys walk or fly. The right button stays the scan.
- What it will do is seen, not told: before the press the thing under the pointer answers a little (ice glistens, a beast lowers its head, a seam glows).

## How it grows

Same way as the eye and the jump (`src/story/grow`): finds, then a real piece, then fitted by hand. Each piece of gear has **three stages, and each is a new thing one can do, never a percentage**. Example, the line: 1 pulls small things; 2 carries him, he swings; 3 two ends, ties two things together.

Pieces come from: the old ship, belts, stations, dead machines, and peoples (a smith one made may make a better one: this ties to the villagers who change at once). What a people gives depends on what it is and how one treated it.

## First set

| Pilot | Act | Ship | Act |
| --- | --- | --- | --- |
| torch (has it) | heat | hot engine (being built with the river) | heat |
| line | pull | harpoon | pull |
| pulse glove | push | bow wave | push |
| seed sling | grow, water | belly hold: water, seed, stone | water, grow, push |
| cutter | cut | lance | cut |
| spark rod | shock | arc | shock |
| dome | ward | skin (from the belts) | ward, heat |
| the glass (has it) | scan | the eye (has it) | scan |

**The jump has kinds too.** The three ways peoples leap, drawn for Explore (fold, gate, tide), are three hearts for the ship. She begins with the fold.

## What there is to use it against

Weapons without a danger are toys. In this order:

1. **Falling rocks** towards a village: push, cut or catch them. Comets and impacts are in the sim.
2. **Old guards** on dead stations and wrecks: machines that still do their duty. Stun, outwit, cut off, or wake them to one's side.
3. **Beasts**: herds and hunters on living worlds. Drive off, lead, protect; killing is possible and has a price.
4. **Raiders** in the later belts and between peoples at war: ships that want what one carries.
5. **Warships of a people** one wronged, or that attacks another. The wars are in the sim.

Nobody dies for good: a hit hurts a part, knocks him over, lets go what he carries; the drone or the villagers bring him home. Harm to others is real and stays: a killed beast is gone, a shot at a people closes their doors.

## Rules that keep it whole

- One module of acts; everything that can be acted on **answers** in its own folder. A new piece of gear touches no receiver, a new receiver no gear.
- An act is felt within a tenth of a second: flash, push, dust, sound of light. A miss is seen too.
- No words but one or two, hints as drawn keys. No damage numbers, no bars over heads: hurt is seen on the thing.
- Budgets as in all of Story. State is small: what is worn, at which stage, what hangs in the hatch.
- Explore stays the view from above. What one does here shows there only through what really changed.

## Open

- Does left-button-uses clash with click-to-go in a fight? To be tried with the first two pieces.
- How a people's war reaches one ship without a battle engine: begin with a few ships, seen near, resolved near.
- Balance: at most two new pieces an hour of play.

## Settled after the review

**In code the word is force, not act** (`Act` and `ActKind` are taken).

```ts
type Blow = { force: Force, at: Cell, dir: Dir, reach: number, strength: number, by: 'pilot' | 'ship' | 'world' }
interface Answerer { aim(force: Force, x: number, y: number): Target | null }
interface Target { at: Cell; hit(blow: Blow, dt: number): void }
```

- A scene has a list of answerers: loose things, folk, fires, hull seams, rocks, later ice and beasts. They look at the force, never at the gear. Gear asks `aim` at the press; `hands/errands.ts` gets one errand `{ use, target }`: walk into reach, then hit while held, as welding does today.
- **Answers may send out blows themselves** (fire heats its neighbour, a burst ball waters), a bounded number a frame. Without this nothing unscripted ever happens.
- **No mode with a thing in hand.** A press uses gear only when the thing pressed answers it, and it glints before; else it goes, takes, gives and leaps as today. The pressed thing picks which worn piece answers; `1` to `4` only overrule. `E` does the same towards where he looks. Welding stays with empty hands, a press on her stays the way home, a load in his arms puts gear away.
- **Harm to the living needs a held press with a wind-up one sees**; letting go calls it off. A stray click never hurts anybody.
- The ground is a baked picture. What can move or break is a sprite; soot, wet and scars are marks laid over it; a change of shape bakes anew with the deeds given to the ground and to the ages alike, crossfaded.
- **From the first day, for it is dear later:** a bounded list of deeds in Story's state (which ground, where, what, by whom), places kept by cell and not by number; what a village remembers is saved, with a wrong that a sleep does not wipe; a person can be hurt. To the sim goes only what Explore must show.
- `grow/` stays what it is (her limbs, in their order). Gear has its own state: worn, stage, hatch.
- The row of gear is seen on foot only; aboard her gauges are there.
- Balance: four or five new pieces in a journey, a stage only where a new place asks for it.

**First version, to prove or disprove it:** the push glove (new), the torch (heat) and the ball of water (water), which he has; and one danger: **a burning rock falls towards a village.** He pushes it aside, into the water, a field or, careless, a hut; it lights a fire, water puts it out, folk run, and thank or blame. The page stages it; the sim's impacts are of years. It fails if aiming the push is fiddly or if nothing of it is felt afterwards.

**Then, each by itself:** the ship's first pair (hot engine from the river, hooks from the belt; only at things that answer and in low flight, for in space the one button flies her); the line; the cutter; guards on dead stations with the spark rod; beasts (none exist in Story yet); raiders and warships last.

**This changes the pilot design**, which said "no shooting, no crafting": weapons are the owner's new wish. They answer dangers; there is no loop of fights, for the game is one to rest in.
