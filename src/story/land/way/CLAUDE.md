# Way

How one on foot gets round water, rocks and walls to where he was sent.

- `Floor` is the ground in squares of 4x3 cells: where one can stand, which neighbours he can step to, what hangs together. One serves all who walk there. It looks at the ground a little in each frame, already while he stands, and starts anew when the ground is another or after `forget()`.
- `Way` is one walker's. `lead(dt, who, blocked)` before each step: a goal the straight line leads to costs nothing; else one search (`search.ts`), once for each goal, with a budget a frame (`WORK`). A goal that comes while it looks, or within `AGAIN.led` seconds, waits its turn and is not lost: under a held button it moves in every frame. It sets `who.via`, the corner he heads for, and cuts corners he can walk past straight.
- Where no way leads, `goal` becomes the nearest place he can reach, and `lead` returns true once, when he stands there: he shakes his head (`Pilot.nay`). It never tries on the spot.
- `scout(from, to, near)` and `corners(from)`: the same way for someone it does not lead, for the hints (`hints/guide.ts`); on a `Way` of its own over the same `Floor`, with a smaller budget (`WORK.scout`).
- No path is drawn, ever.
- The rule for one step is the pilot's own (`land/pilot/pilot.ts`, `Pilot.step`). What bars him there must bar him in `Floor.free` and `Floor.line` too, or he is sent where he cannot go. The cleft is such a case: the climb down is allowed as far as `CLIMB.down`, so `Here.lost` bars its brink in both.
