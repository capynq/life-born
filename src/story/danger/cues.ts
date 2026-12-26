import type { Load } from '../hands/things/load'
import type { LandScene } from '../land/landScene'
import { topOf } from '../village/folk/fires'
import { apart } from '../village/lay/lie'
import type { Hut } from '../village/village'
import type { Cue } from '../hints/cue'
import { GROUND_CUE } from '../hints/hints.constants'

/* The rock that falls, once he stands where it can be pushed and only looks at it. */
export function fling({ danger: { rock }, here, afoot: { pilot }, works: { hands } }: LandScene): Cue[] {
  if (rock === null || rock.flung || pilot.goal !== null || pilot.gait > 0 || hands.busy || !hands.palm.worn || hands.answerers.ahead('push', pilot) === null) {
    return []
  }
  return [{ act: 'fling', x: here.x(rock.seen.x), y: here.flat(rock.seen.y) - GROUND_CUE.rock }]
}

/* The nearest house about him that burns: then it is water, and nothing else. */
export function blaze({ danger, afoot: { pilot } }: LandScene): Hut | null {
  const near = danger.fire.burning.map((k) => k.hut).filter((k) => apart(k, pilot) < GROUND_CUE.fire)
  return near.sort((a, b) => apart(a, pilot) - apart(b, pilot)).at(0) ?? null
}

export function douse({ here }: LandScene, hut: Hut, load: Load): Cue {
  return { act: 'douse', load, x: here.x(hut.col), y: here.flat(hut.row) - topOf(hut) - GROUND_CUE.roof }
}
