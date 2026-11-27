import { describe, expect, test } from 'bun:test'
import { GalaxyWatch } from '../src/app/galaxies'
import type { GalaxyWatchPort } from '../src/app/ports'
import { HOLE_STATE } from '../src/features/smbh'
import type { Galaxy } from '../src/galaxies/tracker'
import { Kind } from '../src/sim/bodies'
import { galaxyCardLines } from '../src/ui/describe'
import { holeShareOf } from '../src/ui/devReadouts'
import { OnceKeys } from '../src/ui/onceKeys'
import { allocateFrame } from '../src/worker/frameData'

function watchOver(frame: ReturnType<typeof allocateFrame>): GalaxyWatch {
  const port = { latest: () => frame, now: () => 0, holeState: () => undefined, blackHoleMass: () => undefined } as unknown as GalaxyWatchPort
  return new GalaxyWatch({ seed: 1, ui: {} as HTMLElement, onces: new OnceKeys(), haloPairs: undefined, heartTitles: undefined, port })
}

describe('the central hole share of a galaxy with no covering halo (LB-14)', () => {
  const frame = allocateFrame(8)
  frame.count = 3
  frame.id[0] = 1
  frame.kind[0] = Kind.Star
  frame.mass[0] = 300
  frame.id[1] = 2
  frame.kind[1] = Kind.Star
  frame.mass[1] = 500
  frame.id[2] = 9
  frame.kind[2] = Kind.BlackHole
  frame.mass[2] = 200
  frame.holeState[2] = HOLE_STATE.belowTarget
  const galaxy = { uid: 5, members: new Set([1, 2, 9]), cx: 0, cy: 0, radius: 10, stellarMass: 1000 } as unknown as Galaxy

  test('the dev row and the card read the same hole over the same stars', () => {
    const watch = watchOver(frame)
    const dev = watch.holeFacts(galaxy, { stellarMass: galaxy.stellarMass })
    expect(dev).toEqual({ mass: 200, stellarMass: 1000, full: false })
    expect(holeShareOf(dev)).toBe(0.2)
    const live = { stars: 2, whiteDwarfs: 0, neutronStars: 0, blackHoles: 1, galaxySuns: 5, planets: 0, habitable: 0, age: 1 }
    const card = galaxyCardLines({ name: 'Velor', tag: 'LBG-1' }, 'Elliptical', live, undefined, dev)
    expect(card.hole).toBe(`Black hole pulls like ${Math.round(100 * (holeShareOf(dev) ?? 0))}% of its stars`)
  })
})
