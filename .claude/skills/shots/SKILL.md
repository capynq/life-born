---
name: shots
description: In-game screenshots, zoom sweeps and gifs of Life-Born from a plan file, before beside after. Use to judge or show a visual change; do not write a one-off screenshot script.
---

# Screenshots from a plan

1. `bun run guard -- --time 1800 bun scripts/shots.ts <plan.json> [--before <commit or folder>] --out <dir>`. Put the plan and the output in your scratch folder.
2. It freezes a copy of the working tree and runs its own Vite on a 52xx port; `--before` adds a second copy. Edit on while it shoots.
3. It takes the browser lock itself, in turns under 2 minutes. `SHOTS_LOCK` names another lock folder; `SHOTS_WAIT_MS` bounds the wait (10 minutes).
4. Out, in `<dir>`: `sheet.png` (before beside after), each single picture (`<name>.png`), and a `<name>.gif` for each film, whose frames are in `<dir>/frames`. A run first removes the files its plan writes. Any failed picture: exit 1 with the reason. A shot cannot be named `sheet`.
5. A plan needs a save file (Export in the settings window, key `,`). The top level holds defaults for every shot in `shots`; save paths are relative to the plan.
6. `select`: `{"kind": "galaxy" | "home" | "planet" | "moon" | "binary" | "star" | "hole" | "neutron" | "dwarf" | "rogue" | "comet"}`, or `{"id"}`, `{"world": [star id, slot]}` (any planet), `{"name"}`, `{"at": [x, y]}`.
7. `zoom`: a number, `"x4"` (4 times the game's framing), `"max"`, or a list of them; `sweep`: `{"from", "to", "steps"}`.
8. `clock`: `"paused"` (default) or years a second, then `wait`: `{"years"}` or `{"year"}`. `film`: `{"seconds", "fps", "zoom": {"from", "to"}}`; a film with a running clock turns reduced motion off, or ships stand still.
9. Also `window`, `uiScale`, `nebulae`, `reducedMotion`, `worldView`, `civMap`, `hud`, `crop`, `selected`, `settle`.
10. The disc turn is pinned and toasts and tips are hidden, so the same plan gives the same pictures, except for films with a running clock.

```json
{
  "save": "late.lifeborn",
  "shots": [
    { "name": "galaxy", "select": { "kind": "galaxy" }, "zoom": ["x0.5", "x1", "x4"] },
    { "name": "home", "select": { "kind": "home" }, "zoom": ["x1", "x8", "max"] },
    { "name": "dive", "select": { "kind": "home" }, "crop": [720, 450], "film": { "seconds": 3, "fps": 10, "zoom": { "from": "x1", "to": "max" } } }
  ]
}
```
