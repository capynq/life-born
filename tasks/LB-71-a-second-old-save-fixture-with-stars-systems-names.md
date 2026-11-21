---
id: LB-71
title: A second old-save fixture with stars, systems, names and saved bodies
kind: task
status: done
priority: P1
size: S
area: [saves]
depends: []
owner:
created: 2026-11-21
done: 2026-11-21 388534d
---
## Why

tests/fixtures/save-f4c5694.v8.gz is a save at 10 game-s: 4,542 dust and dark-matter bodies, no stars and no planetSystems rows. It proves that old saves load, but not that their stars, system records, names or saved bodies survive. A fixture with that content has to be made from today's build, before LB-63 or LB-64 change the save's shape.

## Done when

- A second fixture made by today's build: a default-universe save at about 10 game-minutes with stars, planetSystems rows, a few named stars and planets, and a few saved bodies in the page state. It should be at most about 1 MB gzipped, made by a committed script.
- tests/save-tolerant.test.ts loads it the way the page does, steps 1,000 steps, and checks that the records, names and saved bodies are still there.
- The first fixture is untouched. CLAUDE.md names both fixtures as never to be regenerated.

## Notes

- Found by the real-time planets rule probe (tmp/planets-rt/rule-probe.md, Q4).
- Landed as 388534d: tests/fixtures/save-0d09c47.v8.gz (192 KB) and scripts/make-save-fixture.ts. The page state holds real names and saved refs. The other controllers are fresh defaults (the feed log is empty), so the fixture does not prove much about them.
