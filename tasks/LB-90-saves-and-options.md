---
id: LB-90
title: Saves and options
kind: task
status: done
priority: P2
size: S
area: [saves]
depends: []
owner:
created: 2026-11-22
done: 2026-11-22 e337819
---
## Why
Batch J of the 2026-11-22 swarm audit (docs/design/2026-11-22-swarm-audit.md). What the player sees today: Importing a forming universe reopens the default save for its seed. A resumed forming universe loses its options on restart. The bit-exact guard ignores the metal and spin columns.

## Done when
- Options travel with the save, and the guard covers every saved column.
- Rule: Decide at the forming and metals flip; most of these disappear once those become the default.
- Every item in Notes is fixed, or dropped with a reason written here.

## Notes
Scope: save and page.

Items (severity, recheck verdict, audit id):
- medium, confirmed, L09-1: Importing a forming universe reopens the default save for its seed Outcome: moot (forming is a removed option: planets forming is in REMOVED_OPTION_KEYS, so the record re-keys to the frozen default key).
- medium, confirmed, L09-2+L09-3: Resumed forming or metals universe loses its options in the URL and restart Outcome: moot (forming and metals are removed options, so there is nothing to lose from the URL or restart).
- medium, confirmed, L09-7: Bit-exact guard ignores metal, rot and rotAge columns Outcome: not in this batch (save guard, another batch).
- low, confirmed, L09-4+L09-5: Late-story era history and idle-tour memory are not saved Outcome: late-story state is saved (lateStory in SaveRecord page). Idle-tour firstDone parked: it needs a new page-state field and a restore path through main.ts.
- low, confirmed, L09-6: First-light skip's 16x rate is saved, then welcome card cites it Outcome: fixed, the save writes the rate from before the skip (FirstLightSkip.restingRate), so the left-it-at line cites only a speed the player set.
- low, partly true, L09-8: Metals-planets key and system-record fields added without a RULES_VERSION bump Outcome: moot (the metals key is frozen and the metals option is removed).
- low, confirmed, L10-1+L10-2+L10-3+L09-9: Save key counts flags the sim ignores, giving one universe several slots Outcome: moot for halos, smbh, quasar, binaries, metals and galaxy (removed, keys frozen). Not moot for spin: clientBoot passes it to the worker, so ?spin is a live option with its own key.
- low, confirmed, L18-2: starLedger keeps one number per birth, forever Outcome: not in this batch (starLedger, another batch).
- Done: L09-7 and L18-2 in e337819 (fullStateHash covers every column; birth masses binned); L09-6 in c4801cf; L09-1, L09-2+L09-3, L09-8, L10-1..3+L09-9 moot after LB-93/LB-94 (options removed, key frozen). Parked: idle-tour memory in saves (needs a page-state field; small, any later batch).
