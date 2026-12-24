---
name: land
description: Commit finished work in Life-Born - review, verify, commit by explicit paths, task note and board. Use when a change is ready to land.
---

# Landing a change

1. `git status --short`. List the paths that are yours. Anything else is someone else's (another agent or the owner): leave it out, and ask before touching it.
2. `bun run check`.
3. Two isolated `reviewer` agents on the diff, each given the code and not your conclusion. Fix what is real.
4. For a sim change, run the `speed-gate` skill. The long goldens are part of `bun run verify`.
5. Before committing, add a dated note to the task file (what landed, what was measured, what is owed), set its status (`tasks/README.md`) and run `bun run board`. Those files go in the same commit.
6. Write the commit message to a file in the scratchpad, with the session's attribution lines at the end.
7. `bun run land -- --quick -F <message file> <paths...>`, naming every path. It freezes them, runs check, the tests the change can move and the build in a clean copy, and commits; it never pushes. Leave out `--quick` for a change to the sim (its tests are nearly all of them) or to the test tools. A quick commit owes a full run: `bun run verify -- --head` in the background, soon, and before the next sim change. If that goes red, mending it comes before all else. `--accept-new` lets the list of code-rule exceptions grow: only the main session uses it, and says why in the message. Exit 1 means nothing landed: fix and run it again. Exit 3, `LANDED, but the index needs repair`, means the commit IS made: do not run it again; once no git process is at work, run the `git ... reset` command it printed, then check `git status`. Commits are live for the owner on port 5173.
8. A new fact about how an area works goes in that area's `CLAUDE.md` or rule file, never in the root `CLAUDE.md`.

Never `git add -A` or `git add .`, never a personal email, never push unless the owner asked.
