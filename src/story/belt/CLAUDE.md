# The belt between the worlds

Only where her star has an asteroid belt. In dev `&belt` gives the first star one, with the ship beside it.

- `family.ts` makes the great rocks from the system's record and seed, the same each time; one or two carry ore (`lodes`). `greats.ts` bakes them in small steps: small ones for afar, one fine one for the rock she is by.
- `mooring.ts` is an `Anchor` of the flight's field: among the rocks the view comes closer while she is slow, and one that she runs into throws her back and hurts her. `beltPost.ts` joins it to the flight, as `station/post.ts` does the station.
- **Everything here answers forces** (`src/story/force`). `Mooring.aim('pull')` is a rock beside the ship (places are steps of space): the post strikes it through her `belly` piece (`gear/aboard.ts`, the hooks), and she is drawn in. `rock/flame/seam.ts` and the hooks in the stone (`rock/peril/tethers.ts`) answer `heat`, his cord (`rock/cord.ts`) answers `pull` and brings him down beside her. Which piece he uses on the rock, `Gear.pick` says (`rock/flame/working.ts`).
- `rock/rockScene.ts` is the pilot out on the cord: walker, hands, carry and fetcher are the station's, on `groundOf` the rock. The hook that fetches him is only for one who does nothing.
- A lump has a rim (`look/rim.ts`), and its seam is the part of it under the ground (`look/lodeLine.ts`). `rock/flame/cut.ts` leads the flame along it: too fast (`FLAME.clean`) tears the stone, and with `FLAME.torn` of it torn the lump leaves as small pieces. A freed lump leaves a bowl: `hollow` digs the outline, `Solid.redo` reads it again.
- **What goes wrong has a cause and is seen first** (`rock/peril/perils.ts`). A knock is a lump that breaks free or the other rock that touches this one. The first wakes the hook that sits badly from the start (it slides, and a flame sets it for good; let be, she rises and tips on the other), the next the slab with the crack (it groans, falls out, and bares one more lump). `passer.ts` comes by from afar and throws off who does not hold on (`S`, or a tool at work). Nothing hurts him, and no ore is lost but what he leaves to drift.
- The picture turns with the rock: his ground stays, sky and star go round (`look/turningSky.ts`, `DAY.overS` a round). Its sky is painted once on a sheet wide enough for every corner, by `FlightScene.wide`, while the hooks draw her in. For calm eyes neither sky nor star moves.
- A piece that leaves the picture is one of `strays.ts`: the ship has it if she comes gently, too fast it breaks.

`kept.ts` is what a save keeps: ore (a whole lump is `WORTH` small ones), and of this star's rocks the taken lumps (stowed in her, or left to drift away before his eyes), the set hook and the fallen slab, done again on the fresh rocks by `BeltBook.open`. Ore outlasts a star. A lump that is loose or on his cord is not saved and not taken: after a reload or a leap, and when she lets go of the rock, it is in its seam again, uncut (`mend` in `family.ts`). If one small piece of a broken lump is stowed, the lump is taken, and the others become strays.

Tests: `tests/story-belt.test.ts`, `tests/helpers/beltRig.ts`.
