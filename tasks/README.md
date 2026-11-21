# Tasks

The Life-Born task board is a set of Markdown files. Each task is one file. [BOARD.md](BOARD.md) is generated from them and lists the tasks by status.

## Files

- `LB-<n>-<slug>.md`: one task. `<n>` is the id number and `<slug>` is lower-case words with hyphens. The filename must match the `id` field.
- `BOARD.md`: generated. Never edit it by hand.
- `README.md`: this file.

## Task format

Each file starts with a frontmatter block. Use exactly these fields, one per line, in this order, with no comments after a value:

```
---
id: LB-12
title: Saves survive updates
kind: task
status: next
priority: P1
size: M
area: [saves, ui]
depends: [LB-10]
owner:
created: 2026-11-21
done:
---
## Why

## Done when

## Notes
```

Allowed values:

| Field | Values |
| --- | --- |
| `id` | `LB-<n>`, unique |
| `title` | one line of text |
| `kind` | `task`, `bug`, `idea` |
| `status` | `idea`, `backlog`, `next`, `doing`, `review`, `done`, `dropped` |
| `priority` | `P0` (now), `P1`, `P2`, `P3` (deep backlog) |
| `size` | `S`, `M`, `L`, `XL` |
| `area` | a list of lower-case words, for example `[saves, ui]`, or `[]` |
| `depends` | a list of task ids, for example `[LB-10]`, or `[]` |
| `owner` | who is working on it now (a name or a session), or empty |
| `created` | `YYYY-MM-DD` |
| `done` | empty, or `YYYY-MM-DD <commit>` when the task is done |

Rules the check enforces: a `doing` task needs an owner; a `done` task needs a `done` date and commit, and a task with a `done` date must be `done`.

Statuses mean:

- `idea`: not yet agreed, may never happen.
- `backlog`: agreed or known, not scheduled.
- `next`: scheduled, in build order.
- `doing`: someone is working on it. Set `owner`.
- `review`: finished, waiting for a check. Keep `owner` so the reviewer knows who to ask.
- `done`: finished and committed. Set `done` to the date and commit hash, and clear `owner`.
- `dropped`: decided against. Keep the file, so the reason stays in the repo.

The body has three sections, in this order. `Why` says why the task exists. `Done when` lists concrete checks, one per line. `Notes` links the source, a design report or a decision.

## Commands

- `bun run board`: check every task, then regenerate `BOARD.md`. Prints the problems and writes nothing if any are found.
- `bun run board new "Title" [--kind idea] [--priority P2] [--status next] [--size M] [--area saves,ui]`: create the next free id with the template, then regenerate the board. Defaults: kind `task`, status `backlog` (`idea` for an idea), priority `P2`, size `M`.
- `bun run board check`: check only, and fail if a task is invalid, an id is duplicated, a dependency is missing, a filename does not match its id, or `BOARD.md` is out of date. The test `tests/tasks-board.test.ts` runs the same check.

## Workflow

- **Add an idea:** `bun run board new "Short title" --kind idea`. Fill in `Why` and `Notes`, then run `bun run board`.
- **Claim a task:** set `status: doing` and `owner:` to your name, run `bun run board`, and commit the change with the code.
- **Hand it to review:** set `status: review`, keep `owner`, and run `bun run board`.
- **Close it:** set `status: done`, set `done: <today> <commit hash>`, clear `owner`, and run `bun run board`. Commit the task file with the work it describes.
- **Drop it:** set `status: dropped` and say why in `Notes`.

Dependencies are checked for existence only. Read the `depends` list before you start, and do not start a task whose dependencies are not `done`.

## Where other things go

- Decisions the owner made go in [docs/decisions.md](../docs/decisions.md), newest first, one bullet each.
- Design reports and advisory analyses go in [docs/design/](../docs/design/), with a dated file name. Their figures are estimates and need checking before use.
- Session notes, scratch work and measurements that are not decisions stay out of the repo.
