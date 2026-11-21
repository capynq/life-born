---
id: LB-60
title: Opening a universe file asks with a browser confirm, not a game panel
kind: task
status: done
priority: P3
size: S
area: [ui, saves]
depends: []
owner:
created: 2026-11-21
done: 2026-11-22 4044820
---
## Why

When opening a universe file would push out one of the three stored universes, src/save/universeIO.ts asks with window.confirm. The browser's own dialog breaks the game's look and shows a raw date.

## Done when

- The question is a game panel in the welcome or settings style, names the universe that would be removed with its age and star count, and offers Open and Cancel.
- Cancel and Open behave as today, which LB-4 checked in the browser.

## Notes

- Found in the LB-4 review (c412a54).
