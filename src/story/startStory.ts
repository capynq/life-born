import './story.css'
import { startClient } from '../app/clientBoot'
import type { Touch } from '../app/touch/touch'
import type { BootPlan } from '../save/boot'
import type { StartEnv } from '../save/startup'
import { reducedMotion } from '../ui/motion'
import { syncSeedUrl } from '../ui/params'
import { wireDevStory } from './devStory'
import { Input } from './flight/input'
import { Needs } from './flight/needs'
import { GlobeClient } from './globes/globeClient'
import { Hints } from './hints/hints'
import { Journey } from './journey'
import { Lore } from './lore/lore'
import { Wheel } from './map/wheel'
import { Loop } from './play/loop'
import { Stage } from './play/stage'
import { bakeGrain } from './sky/grain'
import { Universe } from './sky/universe'
import { Burst } from './start/burst'
import type { FlungFrom } from './start/flung/flung'
import { Link } from './start/link'

/* So many rows of the gas's grain are one piece. */
const GRAIN_ROWS = 8

/* Story from the touch of the Singularity, or from where a save left her: one canvas, one loop, one scene at a time. */
export async function startStory(plan: BootPlan, env: StartEnv, touch: Touch | null): Promise<void> {
  if (touch === null) {
    for (const _ of pieces(plan, env, null)) {
      /* All at once, under the menu's last picture. */
    }
    return
  }
  const begun = pieces(plan, env, touch)
  let go: () => void = () => undefined
  await touch.through((function* () {
    go = yield* begun
  })())
  await touch.asked()
  go()
}

/* What Story is made of, a piece for a frame of the scene before it, so that none of its frames waits. What comes back lets the universe begin. */
function* pieces(plan: BootPlan, env: StartEnv, touch: Touch | null): Generator<void, () => void> {
  const resumed = plan.kind === 'resume' ? plan.record : null
  const { seed, options } = plan.kind === 'resume' ? plan.record : plan
  const calm = reducedMotion()
  const stage = new Stage()
  /* The scene before it stays in sight until the fire is there. */
  stage.canvas.hidden = touch !== null
  const input = new Input(stage.canvas, stage.cell)
  yield
  const link = new Link(startClient(seed, options, plan, 0), seed)
  yield
  /* A kept Story stands at the year it was left in, from the worker's first step on. */
  if (resumed !== null) {
    link.tempo.rest()
  }
  const lore = new Lore()
  if (import.meta.env.DEV) {
    lore.grown.springs = new URLSearchParams(location.search).has('springs')
  }
  const hints = new Hints(lore, input)
  const loop = new Loop(stage, (dt) => {
    link.step(dt)
    journey.step(dt)
  }, hints)
  /* Journey keeps `thrown` for good, and is not to keep the scene with it. */
  let scene = touch
  const thrown = (): FlungFrom => {
    const cell = stage.cell()
    const at = scene?.hero() ?? { x: innerWidth / 2, y: innerHeight / 2, size: 0, lean: 0 }
    input.letGo()
    stage.canvas.hidden = false
    scene?.end()
    scene = null
    return { x: at.x / cell, y: at.y / cell, size: at.size / cell, lean: at.lean }
  }
  while (touch !== null && !bakeGrain(GRAIN_ROWS)) {
    yield
  }
  const sky = new Universe(link.matter)
  yield
  const globes = new GlobeClient()
  yield
  const burst = new Burst(touch?.roll ?? 0, calm)
  yield
  const journey = new Journey({ loop, stage, input, wheel: new Wheel(stage.canvas), link, sky, globes, needs: new Needs(calm), lore, did: hints.did, burst, thrown, calm, universe: { seed, options, resumed }, env })
  syncSeedUrl(seed)
  yield
  /* The picture is on the page a frame after it was painted. */
  const shown = (): void => {
    requestAnimationFrame(() => env.onFirstFrame?.())
  }
  if (import.meta.env.DEV) {
    wireDevStory({ loop, link, stage, journey, hints, input })
  }
  if (resumed !== null) {
    loop.go(journey.waking(resumed, shown))
    loop.start()
    return () => undefined
  }
  const opening = journey.opening()
  loop.go(opening)
  yield
  while (!opening.bake()) {
    yield
  }
  return () => {
    link.client.command({ type: 'bang' })
    loop.start()
  }
}
