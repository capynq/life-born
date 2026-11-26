---
id: LB-15
title: selectBody with follow does not set followsBody after a galaxy
kind: bug
status: doing
priority: P2
size: S
area: [camera, selection]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

After a galaxy is selected, selectBody(id, true) sets the follow flag but not followsBody, so the two flags disagree.

## Done when

- After a galaxy selection, then a body selection with follow, both flags agree.
- A test pins it. LB-16 may fix it on the way.

## Notes

- Source: woolly plan, "selectBody followsBody" in the backlog.
