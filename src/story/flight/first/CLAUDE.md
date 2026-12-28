# The first flight (LB-179)

From the bang to the first ground with one key: **W alone, held, brings her into E's reach in about 11 seconds**, and held now and then it does too. `tests/story-first-flight.test.ts` plays both from 24 seeds and all ready-made universes; it is the test to run after any change of `ship.ts`, `gait.ts`, the camera or the worlds' ways. Turning is taught when her nose is really off, not before.

- `firstWay.ts`: `firstSide` finds the clearest place round the ringed world (other worlds, moons, sun, belt), `Lies` pins her there with her nose on it and slides her round out of the others' way for as long as he waits. `firstPace` says how fast she goes; beyond the first stretch she is faster only with her nose on it, so that flying away never runs off.
- She goes with that world (`Ship.mate`) until she is `WAY.ends` cells off or he stood on a ground: that is no pull, only what she rests against. With his hand off the key she coasts (`WAY.glides`).
- `adrift/coldHands.ts`: a key held while her engine is out only shakes her nose.
- **Both in the picture**: until the first landing `view/camera.ts` (`both`) draws the view back for her and the world, down to `BOTH.least`; his first turn of the wheel ends that. Farther off the world is a small picture of itself in its ring at the edge (`SMALL`, `Beacon.small`), which grows as she nears.
- **Speed is seen**: `view/dust.ts`, three depths of specks that stream by her own velocity, streaks when fast, none as she stands, no streaks in `calm`. Decor: dim, at most 0.15 ms.
- The arrows at her (`hints/road/tips.ts`) stand out while her nose is far off the ringed world, and fade as it comes right.
- **The nose stops at the world** (`turns.ts`, only while the beacon `learns`): a turning key held brings her onto the course on which W reaches the world with the way she has (`courseTo`), and no farther, the wrong way round too. The arrows at her stand full, the film shows W. Let go and pressed again the key turns her on, off the course gently (`GENTLE`), elsewhere at once. No key, no turn: it is no pull. Turned away she goes slower (`WAY.astray`).
- **She begins aligned**: what he turned while the years ran ends as the ringed world comes in sight; she turns onto it by herself, once (`FINDS` in `start/arrival.ts`), and only then the keys answer.
- `tests/story-first-clumsy.test.ts`: 60 players who turn and push at random; at least 95 in 100 are there within a minute.
