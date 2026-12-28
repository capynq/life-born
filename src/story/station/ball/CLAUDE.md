# The ball of the house

- `ball.ts`: where it is and how it goes. `bounds.ts` says where it fits (the rooms, less the door the bad night has shut) and where nothing weighs (the well). It moves in steps of `BALL.step` cells, one way after the other, so it is never in a wall, however fast. Test: `tests/story-yard-ball.test.ts`.
- `throw.ts`: E or the button takes it; the pointer aims, F or the button throws, or it is led away with the button down and let go. Without a pointer it flies the way he looks. The dots (`paintAim`) are the same bow as `throwTo`: change both together. With it in his hand E only lays it down (`drop`), but for what the bad night asks. The press that throws it lights no flame.
- `game.ts`: whoever plays in the well is led by the ball (`Dweller.led`). He dives, holds it for a moment and throws it to him, harder each time up to `GAME.most`, as long as he has thrown within `GAME.waitsS`. For calm eyes he plays only when asked. A throw at the hoop he lets through first (`toHoop`). He aims at the pilot only where the ball can come to him.
- `hoop.ts`: up or down through it is a joy; `t` is Infinity before the first, so never put it into a sine.
- `knocks.ts`: lanterns swing, cups fall and stand there again when he comes back (`tidy`). Nobody is hurt by it.
- The ball is not kept.
