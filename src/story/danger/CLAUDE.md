# Danger

A burning rock now and then over a village he knows, and the glove that answers it. Doing nothing is allowed: a village is hurt, never wiped out, and nobody is shown dying.

## The rock

- `dues.ts` says when one comes (`WHEN`: never on a first visit, only with the glove on; kept for each village while she is on its world, so that flying off and back spares it nothing), `danger.ts` where, and puts the rest together. `&rock` in the address brings one a few seconds after he steps out, the glove on (dev only).
- `rock.ts` is the fall alone. Pushed within `FLUNG` seconds of the ground it goes off in a high arc and comes down clear of houses; pushed earlier or later it is only turned (`TURNED`). The rim of the spot turns the colour of the glove's light while a push flings it.
- `rockAnswers.ts` answers PUSH from beside the spot, wherever on the rock or its way the press is. It is `atOnce`: no press is waited for. `Target.seen` is where it is in the picture, `goes` where a blow would send it: that is the bow of dots he sees before he lets go.
- `impact.ts` sends HEAT and PUSH by whoever sent the rock there. A house it hits unpushed is nobody's deed; one he pushed it on is his.
- The light of a hit (`FLASH`) runs in real time, for all else holds its breath then (`slowed`). Its bright core lasts three frames, then only the ring is left.
- `view/trail.ts`: smoke is thinned by a pattern each ball owns and carries along. Never by the picture's own dither: old smoke then breaks up in rows.
- From near `view/near/` draws the rock and the scars in points, `glove/near/` the wave, `village/folk/near/fineFlame.ts` the flames. Each lies on the same cells as its drawing from afar, so what a push or the water hits is what one sees (`tests/story-near-danger.test.ts`).
- While a rock falls the near view eases back until he and the spot fit, and returns after; a turn of the wheel by hand wins. Jolts are smaller from near (`KEEPS.jolts`), inside the sheet's margin.
- Speed: with a rock over a burning village about twice a calm frame; its light over the whole picture (`view/dawn.ts`) is the largest part.
- `cues.ts` tells the hints what to say of rock and fire; their films are `hints/film/dangerFilms.ts`.

## Folk

`fear/minds.ts` orders what takes a person's mind: a blow (he lies), a rock, a fire, him. `regard.ts` reads the last deed he did there on purpose: `saved`, they run to him and hop; harm, they shut their doors for a while. It is read each time he comes near and again after a sleep, so it needs nothing in the save but the deeds.

## Fire (`src/story/fire`)

- A house that burns hands on the very blow that lit it, so the core weakens it, ends it and keeps whose doing it is. Beside that `LOSES` bounds what a village can lose.
- WATER puts it out, wherever it comes from: his ball (`douse.ts`), their jars (`buckets.ts`), a shower (`rain.ts`, only where the world has water in its air, and not every time). Put out before `BURNS.saved` seconds the house stands.
- Scars and lost houses are deeds (`scar`, `burnt`); houses are built up again after `REBUILT` years. A house that burns when she flies on over the edge burns on by its time (`away.ts`): he can come back and save it. A ground made anew under her changes nothing of that; only a sleep ends every fire (`Away.sleeps`).

## The glove (`src/story/glove`)

A row in `gear/pieces.constants.ts`; it lies before the first village until he takes it (`gloveFind.ts`). `palm.ts` holds the press: the core's `Use` grips a stand-in for the thing, light gathers (`charge`), and full or let go it leaves as a `wave.ts`, which strikes when it gets there. People are pushed only while it is in his hand, by a held press and after the core's wind-up.
