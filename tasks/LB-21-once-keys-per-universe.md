---
id: LB-21
title: Once-keys for firsts are global per browser, not per universe
kind: bug
status: doing
priority: P2
size: S
area: [feed, saves]
depends: [LB-4]
owner: claude
created: 2026-11-21
done:
---
## Why

The once-keys that stop a first from repeating (planets and galaxies) are stored per browser, so a new universe in the same browser can skip its own firsts. The pacer also drops "A galaxy forms" in some runs.

## Done when

- Once-keys are stored per universe, in page state.
- A new universe in the same browser shows its own firsts, and a test pins it.

## Notes

- Source: woolly plan, "global planet once-keys"; [event locality](../docs/design/2026-11-21-event-locality.md).
