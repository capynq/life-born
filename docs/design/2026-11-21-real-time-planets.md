> Design (2026-11-21) for LB-64, planets forming in real time. It builds on two read-only probes, `tmp/planets-rt/probe.md` and `tmp/planets-rt/rule-probe.md`. Paths under `tmp/` are job scratch files that are not in the repo.

# Planets form in real time: the first cut

## What the owner decided

Planets grow from a disc after their star is born, cheaply, with a visible timeline on the star's card. They are not ready-made from the first frame (docs/decisions.md, 2026-11-21). Disc inputs come later: dust near the star, metals (LB-63), and the binary regime. This first cut is about timing only.

## Facts that shape it

- A planet is a pure function of (world seed, system id). Every reader keys a planet on its seeded slot index: bookmarks, names, the feed, resume, close-up, the habitable cache and the planet strip. The slot list therefore stays fixed. Formation only decides when each slot appears.
- `bodies.age` is game-s since the body was created, and it resets on every new body. When a star becomes a white dwarf (`planetSystems/events.ts:49`), or two stars merge (`events.ts:25`), the system record moves to a body whose age has restarted. Age alone would make formed planets form again. The record therefore needs its own birth time.
- One game-s is about 2.78 Myr. Giants form in about 1 to 10 Myr, which is 0.36 to 3.6 game-s. Rocky worlds take about 10 to 100 Myr, which is 3.6 to 36 game-s. At 1x, a system finishes forming within about half a minute of its star's birth.
- The first star is born at about 34 game-s, so the earliest rocky worlds appear at about 40 to 70 game-s.
- Readers come in two groups:
  - About 10 page readers, and the sim's strip and release, already pass through one choke point: `lostCause`, `isLost`, `hostMask` and `hostCut`.
  - About 16 page readers index `spec.planets` directly.

## The rule

- **One pure function** in `src/systems/formation.ts`, next to the habitability rule, with no page or sim dependencies:
  - `formsAt(worldSeed, sysId, planet)` returns the planet's formation delay in game-s after the system's birth.
  - Giants (gas and ice) draw log-uniform in [0.36, 3.6]. Rocky worlds draw log-uniform in [3.6, 36]. Each draw comes from `hash32(worldSeed, sysId, planet.index, salt)`, so giants come first on their own.
  - Moons form with their planet.
- **The birth time lives on the record.** `SystemRecord` gains an optional `bornAt` (region.time at `starBorn`), written only while the switch is on. The record copies are object spreads, so they carry it with no change at the copy sites.
  - A record without `bornAt` reads as fully formed. Old saves, and records written with the switch off, need no migration.
- **A slot is forming** while `region.time − bornAt < formsAt(...)`.

## One status, one column

- **Sim:** `isLost` stays as it is. A new `isForming(region, record, planet)` lives beside it, and the strip and release skip forming slots: a planet that does not exist yet cannot be stripped or released. If a host ends before a slot forms, the slot never forms, and nothing is logged.
  - The engulfed count in `events.ts:46` also skips forming slots.
- **Frame:** a new column `sysForming: Uint8Array`, next to `sysMask` and `sysCut` (`worker/protocol.ts:43`).
  - It holds a bit per forming slot, filled by the worker for hosts younger than 36 game-s, and 0 otherwise.
  - The sim is the only place that evaluates the rule. The page reads the bits, so page and sim cannot disagree.
- **Page:**
  - `lostCause(planet, mask, cut)` becomes `slotStatus(planet, mask, cut, forming)`, which returns `'forming' | 'stripped' | 'engulfed' | null`. The `HostColumns` helpers gain `hostForming`.
  - `LostCause`, `SlotStatus`, `SLOT_STYLE`, `LOSS_PHRASE` and `lostSlotStatus` are typed unions, so the type check finds every place that must handle `'forming'`.
  - `visibleSpec` drops forming slots the same way it drops lost ones.
  - The habitable cache key (`render/planetOverlay.ts:125`) gains the forming bits.
- **The 16 direct readers:**
  - Readers that draw or count every planet of a host switch to `visibleSpec`, or to a new `presentPlanets` helper: the close-up scene, drawn offsets, the card's planet count, the galaxy planet total and the hover probe.
  - Readers that index a planet the player has already selected, bookmarked or followed stay as they are. A forming slot cannot be picked, because pick is lost-aware. Slots only move forward from forming to formed.
  - A test pins that a forming slot cannot be selected, bookmarked or reached by Next world.

## What the player sees

- **Star card:**
  - The planet strip shows forming slots in a dim dashed style, with the tooltip "Forming · about N Myr to go".
  - A one-line history under the strip reads, for example, "Born 4.2 billion years ago · giants by 6 Myr · rocky worlds by 80 Myr". It is derived from `bornAt`, `formsAt`, the mask and the cut, with no event log. Bombardment (LB-65) adds its rows here later.
- **System view:** forming slots draw as a faint dust ring at their orbit. It is decorative and dim, distinct from real bodies.
- **Toasts:** none. Optionally one Story first, "The first planets form".
- **Habitability and life:** forming planets are not habitable, so the counts and Next world ignore them for free.

## Switch, pins and saves

- `UniverseOptions.planets: 'ready' | 'forming'`, with the URL parameter `?planets=forming`. It stays out of `universeKey` while it is at its default.
- With the switch off, the code writes no `bornAt` and sets every `sysForming` bit to 0, so the sim is bit-identical and no golden moves. The new frame column is protocol, not save state.
- Flipping the default on is a re-pin: strip and release skip slots that are forming. It also bumps RULES_VERSION, because the record gains a field (CLAUDE.md, LB-67). Old saves keep their planets, which read as fully formed.
- The flip is a separate step after the owner has seen it behind the switch.

## Cost (est.)

- **Sim:** one hash per slot, for hosts younger than 36 game-s only. That is a few dozen hosts at a time, a few microseconds per frame.
- **Frame:** one byte per body.
- **Page:** none beyond reading the bits.

## Build order

1. `formation.ts` with tests, plus `bornAt` written at `starBorn` behind the switch, plus the `sysForming` column. Check that the switch-off path is bit-identical: goldens, LONG_GOLDEN and the 0/2/6 helper hashes.
2. `slotStatus` and the page readers, the card strip and history line, and the dust ring. Check with the trace and screenshots of a young star under `?planets=forming`.
3. The owner looks. Then the flip, with a RULES_VERSION bump and re-pins.

It waits for LB-61, which flips the galaxy default and re-pins the same goldens.

## Questions for the owner (defaults in use)

1. **Windows.** Giants within about 10 Myr and rocky worlds within about 100 Myr, so a system finishes forming within about half a minute of its star's birth at 1x. Default: yes, real timescales.
2. **A dim dust ring for forming slots in the system view.** Default: yes.
3. **A Story first, "The first planets form".** Default: yes. It is a first, so it follows the toast rule.
4. **Disc inputs.** Should dust near the star at birth, and metals once LB-63 lands, decide how many slots form, so that some slots never form? Default: later, as LB-64 part 2 with a stored disc budget.
