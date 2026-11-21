---
id: LB-55
title: Story: a burst row counts as saved when one member is saved
kind: bug
status: done
priority: P3
size: S
area: [ui, codex]
depends: []
owner:
created: 2026-11-21
done: 2026-11-22 b129b4f
---
## Why

A planet subject counts as saved when its star is saved (SavedBodies.isSavedSubject), and a collapsed burst row such as "5 habitable worlds found" is judged by its one subject. In the Codex shots, two habitable-world bursts showed in Story with the saved icon although they are aggregate rows.

## Done when

- A burst row reaches Story only when the saved body is the row's own subject, or the burst shows the saved member by name.
- A unit test covers a burst with one saved member.

## Notes

- Found in tmp/codex/shots/c5-story.png during the LB-1 review; src/ui/storyRules.ts, src/app/savedBodies.ts.
