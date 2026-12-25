---
paths:
  - "src/features/{civs,worlds,life,hand}/**"
  - "src/systems/**"
---

# Life, civilisations, worlds and powers in the sim

The pure models are in `src/systems` (`civ`, `world`); `src/features` runs them in the sim. None of this adds a body column or a component: it lives in feature state and `SystemRecord` fields, so body goldens stay. Each has its own digest (`lifeDigestOf`, `civDigestOf`, `handDigestOf`, `worldDigestOf`).

## Life (`src/features/life`)

- One entry per ever-habitable slot, written by the life system (`post`, 1 Hz) and by two hooks (a lethal hit, a flip of a host's traits). Each host is read once every 12 ticks; each read banks the time since `lifeAt` and times a change at the moment the light curve made it (`changeTime`).
- Life slots: a planet index below 8, a moon 64 + 8 x slot + moon (`SystemRecord.moonLife`, `moonAt`), a rogue 128 + its origin slot. Moon and rogue life is capped below minds. `isPlanetLifeSlot` (`src/systems/moons.ts`) is the one planet test; civs and the page read nothing else. `planetLifeDigestOf` is the part moons and rogues cannot move.
- A home people that ends by its own hand or fades while seated on its birth world at minds lowers that world's life one step (`peopleEnd.ts`), so a second people can rise there.

## Civilisations (`src/features/civs`)

- The model of `src/systems/civ` runs on the sim's own light graph (append-only light index per `sysId`, re-read from the bodies every 300 steps). A CivLoop jumps from key to key; one pass runs last in `post`. Commands are year-keyed (`civWatch`, `civMayAsk`, `civChoice`). Which peoples may ask is by civ id (`src/systems/civ/askers.ts`): a saved home world turns its people on, the card's key any people. The digest covers the model's numbers and graph inputs, never watch, askers or asks.
- The worker's ask hold and 1 yr/s ceiling are gated by `setPace {scale, player}`.
- The seat fields on `Civ` are lazy: absent means seated on the birth world.
- Ships: a settle or probe key carries its launch year, so that launch <= civ year <= arrive. Star swarms (`src/systems/civ/swarm.ts`) raise production; a derelict decays on read. Trade flow per link ships in the `civLights` columns.

## Powers (`src/features/hand`)

Feature state (sparks spent, last answer) and `SystemRecord.hand` (climate nibbles, comet bits, `struck`, shield rows, marks; absent when empty), driven by the year-keyed `hand` command. A fall by the player's hand carries `LIFE_CAUSE.hand`.

## Home worlds (`src/features/worlds`)

- One `WorldRecord` per home world of a civ, fed by a script hook the civ loop calls after every key, command and hook (`setCivScript`), which queues a row only when a field the world reads changed. Nothing flows back into the civs.
- A post pass after the civ pass ticks at most `WORLD_TICKS_PER_STEP` a step over the worlds furthest behind and builds land in slices (`src/systems/world/globeLand.ts`). Land is cache, rebuilt from the record's land key. A unit of budget is a world's next whole tick with the war ticks before it.
- The watched world (`watchWorld`) is made current after every loop run; saves and `worldDigestOf` first catch every world up to the civ year, so results do not depend on which world is watched. Tables go out only on a stamp change (`src/worker/worldTables.ts`).
- Land follows the planet: the land key is read again after a hand climate step or a wet or bare flip, and every 300 steps otherwise. A change is queued as a year-stamped land row and applied when the world's ticks reach that year (`remap.ts`: people scale by habitable area, cities on lost sites are ruined, a country with no land ends). Every snapshot carries its land key.
- War: while a home world in the home stages has a war, a war tick falls every `WORLD.warStep` years on every such world; it moves only the wars (`WorldState.warAt`), counting toward no tick count or keyframe. `War.fought` is the front region tried first; `War.attacker` opened the war.
- Records: ended worlds are frozen; `trimEnded` keeps up to `ENDED_WORLDS_KEPT`, dropping whole chains, oldest head first, never one with a living head. A record whose last ruin faded (`WORLD.ruinFadeYears`) is compacted to its log, era book and country looks (`looks.ts`). `ruinShown` (`ruins.ts`) is shared by sim and page.
- Identity: a record has its own id `rid` (absent means the civ id). A people that takes back a lost birth world gets a fresh record with a new id (`RECORD_ID_BASE`); `prev`, the chain walk, the look-back and the world row's `rec` column all name record ids, not civ ids.
