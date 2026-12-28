# The rooms of a living yard, the way into them, and what stirs about it

From the clamp at her ship's tail to the great window: `lock/`, `within/` and `alive/` of the station. All of it stands by the yard alone; a dead station has `alive/wreck.ts` (pieces on slow rounds, a panel that swings, sparks, dust).

What stirs outside, `alive/`:

- `yardLife.ts` joins the wheel, the beacon, small craft, breath, lamps and people behind windows. Everything comes out of the time alone: nothing is stepped, nothing kept, and for calm eyes the time stands at a moment with one craft at its pad.
- It is painted at every size (`g`: cells of the station to one of the picture), from the flight as well as from the scene, so both show the same at the same moment. A part that is smaller than a dot becomes a light, never nothing.
- `wheel.ts` is painted once as a straight band, and each cell of the ring knows its place on it. Turning costs one look per cell; do not bake turned pictures.

The way in, `lock/`:

- `clamp.ts` closes as she comes to lie there. `wayIn.ts` paints the sign over the mouth, which wakes as he comes near, and the light in the mouth.
- `airlock.ts` holds the one rule: never both doors open, no air with the outer one open, weight only with air. It asks where he stands and needs no key. The doors are `doors` of the plan that come and go, so a road through the lock is thought anew when `Home.step` gives a box back.
- On the way out the same sign points out (`WAY_OUT`), and `paintWorks` shows the door that opens next at work while he stands before it: light along it, air that is drawn off.
- `loosened.ts`: what was left in the lock floats and falls. It tells the weight before he feels it.

The rooms, `within/`:

- `home.ts` joins them. `lives` is true once the wall is open on all of it: only then is there something to do in here. `homeView.ts` paints it; `panel.ts` holds each room twice, dark and lit, and mixes. Places are in `places.constants.ts`, what is hard in `plans/yardRooms.constants.ts`: they have to agree.
- For calm eyes the rooms fade in their place (`Home.seen`) where the wall opens for others; `t` handed to anything that moves is the calm time, never `home.t`.
- His lamp does not fall on the outer hull while he is inside (`Shown.housed`): it cost more than all the rooms.

The people, `folk/`:

- A place in `POSTS` belongs to one at a time, so no two ever do the same. `dweller.ts` says what he wants to look like (`want`), `pose.ts` leads each limb there (`eases`): there are no frames, so nothing may set `pose` itself after the start. `figure.ts` hands the pose to the puppet of the villages (`village/`), whose clothes and skins these are.
- A new thing to do is an `Act`: one case in `holds`, one row in `POSTS`, if need be a thing for the hand in `seen`.
- Whoever sits or sleeps does not step aside; whoever sleeps is not spoken to. Of two who meet the later one goes behind the first (`back`), and one who stands leans away (`leans`).
- `lamplight.ts`: a lamp goes out, all who are awake there look up, and after `LAMPS.waitS` the nearest goes to the switch (`LIT_AT`, the last places of `POSTS`, which nobody gets by chance) and lights it, through the same `Deeds.lamp` as he does.
- For calm eyes they go at `PACE.calm`. `led` is a hand that leads one of them for a while (the game with the ball, the bad night): nothing else moves them then, and whoever leads has to let go (`Dwellers.frees`).

What he can do, `deeds/`:

- `deeds.ts` lists it every frame without making anything new (`of`). E does what is nearest by the column (`near`), thing or person alike; what he faces counts as `REACH.faces` nearer. The key over it (`HullCues.works`) comes from the same `near`, so never choose twice. F alone works the pipe: E skips it, and where only the flame has work, there or at a torn cable, he shakes his head and the F key stands and hops (`Errands.flames`), learned or not. With both in reach the hand's key goes first: the one key drawn is always what E does. A new deed is a word in `Deed`, a row in `SHOWS` (`loads/jobs.ts`), a place in `all`, a case in `does`, a picture in `paintDeeds.ts`.
- The ball is `ball/`, the hole in the wall `breach/`: each has its own note.
- By the mouse the ball is caught from `REACH.catches` round it, and `that` takes it where it is by then: it flies on between the press and the deed.
- Whatever is in reach shows its small key, however often he did it (`Cue.stays`, `still`). Over an open bubble it stands higher (`ToDo.under`).
- Pressed while the water runs or the window turns, a deed is remembered (`next`) and done after, if his hand would still choose it there; any other deed forgets it.
- What lasts is `HomeKept` (`kept.ts`), kept with the yard as `home` from the first deed on: lamps that are out, the garden, the world in the window, the whole pipe, one lantern for each thing given, how often he was there, and what is left of the bad night (`breach`). The fruit in his hand and the ball are not.

Nothing bakes in a frame of its own, for the yard, the rooms and the wrecks alike:

- `reach/founding.ts` founds what stands at a star in steps, `Post.beside` then goes on (`reach/making.ts`) for `MAKES_MS` a frame, `HASTENS_MS` when she is near. Until all of it is painted and seen (`Berth.there` is 1) there is no clamp, no key and no landing; one she was kept beside is painted whole while she wakes (`Founding.wakes`), and so when the worlds change while she lies there (`keep/moving.ts`: her last picture stands meanwhile). A new bake is a generator whose steps take 4 ms at most: rows of a plate, one lamp, one room. What a step needs once (`learns` for a lamp's powers, `settles` for a ship's design, `Faults.readies` for the rooms of a wreck) is worked out before it, in steps too.

Tests: `tests/story-yard-lock.test.ts`, `tests/story-yard-home.test.ts`, `tests/story-yard-hand.test.ts`, `tests/story-yard-breach.test.ts`, `tests/story-yard-ball.test.ts`, on `tests/helpers/yardRig.ts`.
