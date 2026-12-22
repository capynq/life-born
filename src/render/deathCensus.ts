import { STELLAR } from '../config'
import { Kind } from '../sim/bodies'
import { DEATH_INTRO_S, DEATH_S } from './death.constants'
import { deathSeed, shapeOfEnd, type StarEnd } from './deathShape'
import type { DeathEffect } from './deathStore'
import { lingerOf } from './linger'
import { LIFE_MAX_S } from './linger.constants'
import type { BodyView } from './view'

/* How the star behind a remnant ended, or null when no cloud was ever thrown off there: an unknown star, or a neutron star that later fell in on itself, whose hole keeps a star too light to have made one. */
function endOf(kind: number, progenitor: number): StarEnd | null {
  if (!(progenitor > 0)) {
    return null
  }
  if (kind === Kind.WhiteDwarf) {
    return 'whiteDwarf'
  }
  if (kind === Kind.NeutronStar) {
    return 'neutronStar'
  }
  return kind === Kind.BlackHole && progenitor >= STELLAR.nsMax ? 'blackHole' : null
}

/* The clouds the remnants themselves tell of: each remnant's id gives the shape and life, its own age how far the cloud has come. This is how a reloaded universe has its clouds again. The explosion is over; only the cloud comes back. A white dwarf in a pair is not found: its body stays the pair's star, whose row has the star's age and no time of the death, so its nebula lives from the event alone and a reload loses it. */
export function cloudsOfBodies(view: BodyView, known: ReadonlySet<number>, time: number): DeathEffect[] {
  const { id, age, progenitor, kind } = view
  const found: DeathEffect[] = []
  if (id === undefined || age === undefined || progenitor === undefined) {
    return found
  }
  for (let i = 0; i < view.count; i++) {
    if (!(progenitor[i] > 0) || age[i] >= LIFE_MAX_S || known.has(id[i])) {
      continue
    }
    const end = endOf(kind[i], progenitor[i])
    const seed = deathSeed(id[i])
    if (end === null || age[i] >= lingerOf(seed).lifeS) {
      continue
    }
    found.push({ kind: 'death', x: view.x[i], y: view.y[i], born: time - Math.max(DEATH_INTRO_S, age[i]), duration: DEATH_S, shape: shapeOfEnd(end, seed), seed, mass: progenitor[i], bodyId: id[i], fast: false, simAge: age[i] })
  }
  return found
}
