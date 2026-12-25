import './story.css'
import { startClient } from '../app/clientBoot'
import { rollKeyFrom } from '../app/bangStage'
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
import { Universe } from './sky/universe'
import { Burst } from './start/burst'
import { Link } from './start/link'

/* Story from the waiting Singularity, or from where a save left her: one canvas, one loop, one scene at a time. */
export function startStory(plan: BootPlan, env: StartEnv): void {
  const resumed = plan.kind === 'resume' ? plan.record : null
  const { seed, options } = plan.kind === 'resume' ? plan.record : plan
  const calm = reducedMotion()
  const stage = new Stage()
  const input = new Input(stage.canvas, stage.cell)
  const link = new Link(startClient(seed, options, plan, 0), seed)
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
  const journey = new Journey({ loop, stage, input, wheel: new Wheel(stage.canvas), link, sky: new Universe(link.matter), globes: new GlobeClient(), needs: new Needs(calm), lore, did: hints.did, burst: new Burst(seed, rollKeyFrom(location.search), calm), calm, universe: { seed, options, resumed }, env })
  syncSeedUrl(seed)
  /* The picture is on the page a frame after it was painted. */
  const shown = (): void => {
    requestAnimationFrame(() => env.onFirstFrame?.())
  }
  loop.go(resumed === null ? journey.opening() : journey.waking(resumed, shown))
  loop.start()
  if (resumed === null) {
    shown()
  }
  if (import.meta.env.DEV) {
    wireDevStory({ loop, link, stage, journey, hints, input })
  }
}
