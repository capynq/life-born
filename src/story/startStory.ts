import './story.css'
import { startClient } from '../app/clientBoot'
import type { Touch } from '../app/touch/touch'
import type { BootPlan } from '../save/boot'
import type { StartEnv } from '../save/startup'
import { reducedMotion } from '../ui/motion'
import { browserStorage } from '../ui/storage'
import { syncSeedUrl } from '../ui/params'
import { wireDevStory } from './devStory'
import { Input } from './flight/input'
import { Needs } from './flight/needs'
import { GlobeClient } from './globes/globeClient'
import { Overlay } from './hints/echo/overlay'
import { Journey } from './journey'
import { Lore } from './lore/lore'
import { Wheel } from './map/wheel'
import { Loop } from './play/loop'
import { Stage } from './play/stage'
import { seek, type Sought } from './ready/begins'
import { Maker } from './ready/maker'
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
    for (const _ of pieces(plan, env, null, null)) {
      /* All at once, under the menu's last picture. */
    }
    return
  }
  /* A universe made already is fetched beside the pieces. */
  const sought = plan.kind === 'fresh' ? seek(plan.seed, plan.options, env) : null
  const begun = pieces(plan, env, touch, sought)
  let go: () => void = () => undefined
  await touch.through((function* () {
    go = yield* begun
  })())
  await touch.asked()
  go()
}

/* The picture is on the page a frame after it was painted. */
function shown(env: StartEnv): void {
  requestAnimationFrame(() => env.onFirstFrame?.())
}

function loreOf(): Lore {
  const lore = new Lore()
  if (import.meta.env.DEV) {
    lore.grown.springs = new URLSearchParams(location.search).has('springs')
  }
  return lore
}

/* What Story is made of, a piece for a frame of the scene before it, so that none of its frames waits. What comes back lets the universe begin. */
function* pieces(plan: BootPlan, env: StartEnv, touch: Touch | null, sought: Sought | null): Generator<'idle' | undefined, () => void> {
  const resumed = plan.kind === 'resume' ? plan.record : null
  const { options } = plan.kind === 'resume' ? plan.record : plan
  const calm = reducedMotion()
  const stage = new Stage()
  /* The scene before it stays in sight until the fire is there. */
  stage.canvas.hidden = touch !== null
  const input = new Input(stage.canvas, stage.cell)
  yield
  while (touch !== null && !bakeGrain(GRAIN_ROWS)) {
    yield
  }
  const globes = new GlobeClient()
  yield
  const burst = new Burst(touch?.roll ?? 0, calm)
  yield
  while (sought !== null && sought.begins === undefined) {
    if (touch?.state.reaching === true) {
      sought.hurry()
    }
    yield 'idle'
  }
  const begins = sought?.begins
  const seed = plan.kind === 'resume' ? plan.record.seed : (begins?.seed ?? plan.seed)
  const made = begins?.made ?? null
  const link = new Link(startClient(seed, options, plan, 0, made?.state), seed)
  /* A kept Story stands at the year it was left in, from the worker's first step on, and so does one made already. */
  if (resumed !== null || made !== null) {
    link.tempo.rest()
  }
  yield
  const lore = loreOf()
  const wheel = new Wheel(stage.canvas)
  const over = new Overlay(lore, input, calm, browserStorage(), (on) => (link.tempo.hold(on), void wheel.take()))
  const maker = new Maker()
  const loop = new Loop(stage, (dt) => {
    link.step(dt)
    journey.step(dt)
    const { frame } = link
    maker.step(journey.stay !== null, frame !== null && frame.runTo >= 0 && frame.worldYear < frame.runTo)
  }, over)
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
  const sky = new Universe(link.matter)
  yield
  const journey = new Journey({ loop, stage, input, wheel, link, sky, globes, needs: new Needs(calm), lore, did: over.hints.did, burst, thrown, calm, universe: { seed, options, resumed }, env, begins })
  syncSeedUrl(seed)
  yield
  if (import.meta.env.DEV) {
    wireDevStory({ loop, link, stage, journey, hints: over.hints, input })
  }
  if (resumed !== null) {
    loop.go(journey.waking(resumed, () => shown(env)))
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
    if (made === null) {
      link.client.command({ type: 'bang' })
    }
    loop.start()
  }
}
