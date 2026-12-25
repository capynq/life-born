import { CRADLE } from '../../features/acts/cradle.constants'
import { configUniverseDefaults } from '../../save/boot'
import { SimHost } from '../../worker/simHost'
import { foundIn } from '../start/wait/foundIn'
import type { Made } from './pack'
import { BREW } from './ready.constants'

function banged(seed: number): SimHost {
  const { scale, voidContrast, spin, fate } = configUniverseDefaults()
  const host = new SimHost({ seed, threads: 0, world: { scale, voidContrast }, spin: spin ?? undefined, fate })
  host.handle({ type: 'command', command: { type: 'bang' } })
  host.handle({ type: 'setPace', scale: 1, now: true })
  return host
}

/* Runs a seed from look to look, as the page's run-up does, until one finds her star. It gives way after every slice, so that whoever runs it sets the pace. Null when the seed has no star in time. */
export function* brewing(seed: number): Generator<undefined, Made | null> {
  const host = banged(seed)
  for (let stop = CRADLE.searchFrom; stop <= BREW.lastYear; stop += CRADLE.searchEvery) {
    host.handle({ type: 'runTo', year: stop })
    do {
      host.advance(1000, BREW.sliceMs)
      host.drainNews()
      yield
    } while (!host.tempo.holding)
    const found = foundIn(host.snapshot(0).frame, seed)
    if (found !== null) {
      const { snapshot, host: kept } = host.takeSave(0)
      return { seed, cradle: found.cradle, state: { snapshot, host: kept } }
    }
  }
  return null
}
