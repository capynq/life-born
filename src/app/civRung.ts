import { STAGE } from '../systems/civ/config'
import type { CivInfo } from './civBook'
import type { SwarmIndex } from './civSwarms'
import { RING_HALF, RUNG, RUNG_I_COVER, RUNG_II_PLUS_LIGHTS, RUNG_III_SHARE, SWARM_HALF, type Rung } from './civRung.constants'

/* What a civ's rung is read from: its stage and home-world cover (civRows), its home ring (civRows column 24), the swarm on its home star, how many of its lights hold a swarm at a half or more (civSwarms), and its galaxy record's star count (frame.galaxies; 0 when it has none). */
export interface RungInput {
  stage: number
  cover: number
  ring: number
  homeSwarm: number
  halfLights: number
  galaxyStars: number
}

/* The civ's rung on the energy ladder (world-sim design 11.1), derived each time and stored nowhere: 0 before it is worldwide; I once worldwide with its home world lit at least half, or spacefaring and after; I+ with its home ring at a half; II with its home star's swarm at a half; II+ with ten such lights; towards III once its swarmed lights are a quarter of its galaxy's stars. A higher rung needs the one it climbs from: II+ and towards III need II. */
export function rungOf(i: RungInput): Rung {
  if (i.stage === STAGE.ended) {
    return RUNG.zero
  }
  const one = i.stage === STAGE.spacefaring || i.stage === STAGE.starfaring || i.stage === STAGE.inward || (i.stage === STAGE.worldwide && i.cover >= RUNG_I_COVER)
  if (i.homeSwarm >= SWARM_HALF) {
    if (i.galaxyStars > 0 && i.halfLights >= RUNG_III_SHARE * i.galaxyStars) {
      return RUNG.towardsThree
    }
    return i.halfLights >= RUNG_II_PLUS_LIGHTS ? RUNG.twoPlus : RUNG.two
  }
  if (one && i.ring >= RING_HALF) {
    return RUNG.onePlus
  }
  return one ? RUNG.one : RUNG.zero
}

/* The rung inputs of one civ from the page's tables: its home star's swarm counts only while the civ holds that light. */
export function rungInputOf(info: Pick<CivInfo, 'id' | 'stage' | 'cover' | 'ring' | 'homeHost' | 'galaxy'>, swarms: Pick<SwarmIndex, 'of' | 'halfOf'>, galaxyStars: (key: number) => number): RungInput {
  const home = swarms.of(info.homeHost)
  return {
    stage: info.stage,
    cover: info.cover,
    ring: info.ring,
    homeSwarm: home !== undefined && home.civ === info.id ? home.swarm : 0,
    halfLights: swarms.halfOf.get(info.id) ?? 0,
    galaxyStars: info.galaxy < 0 ? 0 : galaxyStars(info.galaxy),
  }
}
