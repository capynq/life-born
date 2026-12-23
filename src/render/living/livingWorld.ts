import type { Climate, Surface } from '../../surface/types'
import { ageTierOf, type PlanetLook } from '../../surface/look'
import { OXYGEN_RUNG } from '../../surface/lifeGate'
import { isCloudWorld } from '../../surface/morphPlan'
import type { PlanetSpec } from '../../systems/types'
import { groundKindOf } from '../relief/groundBake'
import { unit } from '../relief/groundGrid'
import type { ReliefLook } from '../relief/reliefLook'
import type { Around } from './around'
import type { Breath } from './aurora'
import { DeckStorms } from './deckStorms'
import { cellsOf } from './lightning'
import { CELLS, FIELD, METEOR, SALT, SEA, VENT, WIND } from './living.constants'
import { hasWarmSea, SeaStorms } from './seaStorms'
import { ventsOf, type Vent } from './vents'

/* What a slot knows of the world it pictures. */
export interface WorldFacts {
  planet: PlanetSpec
  look: PlanetLook
  moon: boolean
}

/* Everything that happens on one world, from its seed and its own facts: nothing here changes from frame to frame. */
export interface LivingWorld {
  storms: SeaStorms | null
  deck: DeckStorms | null
  /* Where its thunderclouds stand; none without clouds over open ground and open water to feed them. */
  cells: ReturnType<typeof cellsOf>
  vents: readonly Vent[]
  /* Whether there is air to carry ash; without it a vent throws a fountain. */
  airy: boolean
  /* How strongly its polar lights burn on a quiet day of its star, 0 for none, and in what air. */
  polar: number
  breath: Breath
  /* The seconds between two meteors; 0 for none. */
  meteorS: number
}

/* A star blows hard while it is young and gently for the rest of its life. */
export function windOf(age: number): number {
  return WIND.least + WIND.young * Math.exp(-age / WIND.calmsS)
}

/* The polar lights of a world: air to shine, a living star to blow, and a field, which small worlds have lost and slow, locked ones hold weakly. */
export function polarOf(airy: boolean, facts: WorldFacts, around: Around, locked: boolean): number {
  return !airy || !around.alive || facts.moon || facts.planet.massEarth < FIELD.leastEarths ? 0 : Math.round(Math.min(1, windOf(facts.look.age) * (locked ? FIELD.locked : 1)) * FIELD.steps) / FIELD.steps
}

/* How many volcanoes show: a world of lava has two; a warm young one, a scorched one or one squeezed by a heavy neighbour has one, or two by its seed; any other has none. */
export function ventCount(surface: Surface, climate: Climate | undefined, facts: WorldFacts, around: Around): number {
  if (isCloudWorld(surface)) {
    return 0
  }
  if (groundKindOf(surface) === 'lava') {
    return VENT.most
  }
  const restless = !facts.moon && (ageTierOf(facts.look.age) === 0 || (climate?.heat ?? 0) >= VENT.hotFrom || around.squeezed)
  return !restless ? 0 : unit(surface.seed, SALT.vent) < 0.4 ? VENT.most : 1
}

function breathOf(surface: Surface, life: number | undefined): Breath {
  if (isCloudWorld(surface)) {
    return 'giant'
  }
  return groundKindOf(surface) === 'land' && (life === undefined || life >= OXYGEN_RUNG) ? 'breath' : 'plain'
}

export function livingWorldOf(surface: Surface, climate: Climate | undefined, look: ReliefLook, facts: WorldFacts, around: Around, locked: boolean): LivingWorld {
  const cloudy = isCloudWorld(surface)
  const airy = look.sides[0].air !== null
  const wet = look.sky !== null && groundKindOf(surface) === 'land' && hasWarmSea(surface, climate)
  const young = ageTierOf(facts.look.age) === 0
  return {
    storms: wet ? new SeaStorms(surface, climate, surface.cls === 'ocean' ? SEA.places.ocean : SEA.places.land) : null,
    deck: cloudy ? new DeckStorms(surface) : null,
    cells: look.sky !== null && (climate?.liquidFraction ?? surface.waterFraction) >= CELLS.liquid ? cellsOf(surface.seed) : [],
    vents: ventsOf(surface, ventCount(surface, climate, facts, around)),
    airy,
    polar: polarOf(airy, facts, around, locked),
    breath: breathOf(surface, facts.look.life),
    meteorS: !airy ? 0 : METEOR.everyS / ((young ? METEOR.young : 1) * (around.belt ? METEOR.belt : 1)),
  }
}
