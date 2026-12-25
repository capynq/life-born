import { MOON_SEED_OFFSET, MOON_SEED_STRIDE, moonSpecAsPlanet } from '../../render/closeFrame'
import type { RigPrep } from '../../render/closeBodyRig'
import { planetSeed } from '../../surface/seed'
import type { PlanetLook } from '../../surface/look'
import type { StorySystem, World } from '../system/storySystem'
import type { GlobeOrder } from './messages'

/* Life shows on a planet, never on its moons. */
function bareLook({ life: _, sown: __, ...look }: PlanetLook): PlanetLook {
  return look
}

/* The facts of a world's globe, with the seeds and in the words the close-up of Explore uses, so that both paint the same one. */
function prepOf(system: StorySystem, w: World): RigPrep {
  const { facts } = system
  const { spec, slot, state, look, around } = facts.planets[w.planet]
  if (w.moon < 0) {
    return { planet: spec, cls: state.cls, starSeed: facts.starSeed, seedIndex: slot, tempK: state.tempK, look, around }
  }
  const moon = spec.moons[w.moon]
  return {
    planet: moonSpecAsPlanet(moon),
    cls: 'barren',
    starSeed: facts.starSeed,
    seedIndex: MOON_SEED_OFFSET + slot * MOON_SEED_STRIDE + w.moon,
    tempK: state.tempK,
    look: bareLook(look),
    moon: { moon, parentCls: state.cls, parentSeed: planetSeed(facts.starSeed, slot), index: w.moon },
  }
}

export const rigPrepsOf = (system: StorySystem): GlobeOrder[] => system.worlds.map((w) => ({ id: w.id, prep: prepOf(system, w) }))
