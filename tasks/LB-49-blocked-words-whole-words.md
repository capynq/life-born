---
id: LB-49
title: Blocked-word filter refuses real names
kind: bug
status: doing
priority: P2
size: S
area: [names]
depends: []
owner: claude
created: 2026-11-21
done:
---
## Why

The blocked-word filter matches substrings, so real names are refused: Trapezium and Grape (rape), Hancock (cock), Dickens (dick).

## Done when

- Short blocked words match whole words only, and longer ones still match anywhere.
- A test pins Trapezium, Grape, Hancock and Dickens as allowed.

## Notes

- Source: morning questions file, afternoon check-in, N1. The owner answered: short blocked words match whole words only.
