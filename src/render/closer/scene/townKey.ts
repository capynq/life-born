import { hash32 } from '../../../sim/rng'
import { PURPOSE } from '../../../systems/world/config'
import type { TownKey } from '../bake/ask'
import type { CloserCity, CloserSite } from '../types'

/* What a city's town is for good. Its harbour goes by what it was founded for: its purpose now changes with an age or a capital, and a street plan may not. */
export const townKeyOf = (city: CloserCity): TownKey => ({ site: city.site, family: city.family, seed: city.seed, port: city.origin !== PURPOSE.mining && city.origin !== PURPOSE.fortress })

const marks = new WeakMap<CloserSite, number>()

/* A number for the land itself, cell by cell: `site.key` names the place, and stays when a sea rises over it or a forest dries out. */
function landMark(site: CloserSite): number {
  let mark = marks.get(site)
  if (mark === undefined) {
    mark = site.key
    for (const field of [site.water, site.rough, site.river, site.cold, site.sand, site.shallow, site.biome, site.down]) {
      for (let k = 0; k < field.length; k++) {
        mark = hash32(mark, Math.round(field[k] * 4096) + k)
      }
    }
    marks.set(site, mark)
  }
  return mark
}

/* The same text for the same town on the same land, and only then. */
export function townText(city: CloserCity): string {
  const { seed, family, port, site } = townKeyOf(city)
  return `${seed}:${family}:${port}:${landMark(site)}`
}
