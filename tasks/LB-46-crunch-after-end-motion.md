---
id: LB-46
title: Crunch: the view still moves after the end
kind: bug
status: doing
priority: P3
size: S
area: [endings, render]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

After the crunch ends, the view still moves at about 90,000 px a second. The base build does this too.

## Done when

- The view holds still after the end, checked against a paused base shot.

## Notes

- Source: woolly plan, E2a fix round ("crunch after-end motion is pre-existing, base 90k px/s").
