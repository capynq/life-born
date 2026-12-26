---
name: speed-gate
description: Check that a sim change in Life-Born keeps its speed - run scripts/speedLock.ts against a base tree with a noise pair and read the result.
---

# Speed gate

`scripts/speedLock.ts` times several source trees in one process, one step each in turn with the order rotated, so they share the same load. Each arm imports its own tree.

## Trees

- `new`: the repo. `base`: the tree without your change, `base2`: a second copy of `base` (a separate folder, or it shares the module instance). `base2` against `base` is the noise pair; without it a ratio means nothing.
- Make a base in the scratchpad: `mkdir -p <dir> && git archive HEAD | tar -x -C <dir>`, then `ln -s "$PWD/node_modules" <dir>/node_modules`. These are read-only arms.

## Run

Two steps, both at `nice -n 19`, in the foreground or as one background command, never with a waiter.

1. Track, each arm on its own universe, 6 gravity helpers by default:
   `MODE=track ARMS=base=<dir>,new=$PWD,base2=<dir2> SEEDS=1,2,3 OUT=<scratch dir> bun run guard -- --gb 8 --time 3600 bun scripts/speedLock.ts`
   It runs to the last mark (`MARKS`, default 1800,3600,5400,7200 game-s), reports every `WINDOW` (600) game-s and saves each arm at each mark. This is long: lower `MARKS` or `SEEDS` for a first look.
2. Marks, each arm resumes its own save and takes `STEPS` (600) steps in `CHUNK` (300) turns after `WARM` steps, 0 helpers by default:
   `MODE=marks ARMS=... FROM=base2=base OUT=<same dir> bun run guard -- --gb 8 --time 3600 bun scripts/speedLock.ts`

A bit-identical performance change only needs equal states: the mark hashes of `base` and `new` must be equal in track, and `FROM=new=base,base2=base` times all arms on the same save. A result-changing change is timed on each arm's own trajectory and saves.

## Read

- Each line prints ms per step per arm and, after the first arm, the ratio to it: `new 1.250 (x1.013)`.
- Compare `new`'s ratio with `base2`'s in the same line. Rows are in `<OUT>/<mode>-s<seed>-t<threads>.jsonl` with bodies, stars, peak, `room0` (steps with no body room), `capHits` and per-system times.
- Gate: every time window within about 10% of base, above the noise pair. Do not average a bad window away.
- A result change shifts the work: check bodies and stars before blaming code, and use `prof` to find the system that grew.
- Report seeds, marks, ratios per window, the noise pair and the load. Only the owner accepts a miss.
