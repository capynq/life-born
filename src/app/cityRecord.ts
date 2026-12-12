import { closerCityOf, familyOf, type WorldLook } from '../render/closer/fromWorld'
import { CAUSE_NAMES, type CloserCity } from '../render/closer/types'
import { countryNameOf, countryOf, type WorldMap } from '../render/worldMap'
import { countryHex } from '../render/worldInk'
import { NO_CITY } from '../systems/world/config'
import { cityName } from '../systems/world/names'
import { cityById } from '../systems/world/state'
import type { City, Snapshot, WorldState } from '../systems/world/types'
import type { CityCardView } from '../ui/cityRow'
import { sunsWords } from '../ui/massScale'
import type { WorldDetail } from '../worker/worldTables'
import { CITY_COPY, RECORD_EVERY_MS } from './citySurface.constants'
import { cityWorldOf } from './cityWorld'
import { sinceText } from './worldTimeText'

/* The town standing on a region now, else its newest ruin (the view follows a site, so a town built over a ruin stays in view). */
export function cityOn(s: WorldState, region: number): City | undefined {
  if (s.city[region] !== NO_CITY) {
    const live = cityById(s, s.city[region])
    if (live !== undefined) {
      return live
    }
  }
  let best: City | undefined
  for (const c of s.cities) {
    if (c.region === region && c.diedAt >= 0 && (best === undefined || c.diedAt >= best.diedAt)) {
      best = c
    }
  }
  return best
}

export interface CityNow {
  city: City
  record: CloserCity
  card: CityCardView
  name: string
}

/* The Closer record of the followed site, made from the watched world's detail: again whenever the detail changes, the site changes or RECORD_EVERY_MS passes (a ruin ages, a blight ends), never every frame (siteOf allocates). */
export class CityRecords {
  private key = ''
  private at = -Infinity
  private now: CityNow | null = null

  read(map: WorldMap, detail: WorldDetail, stamp: number, snaps: readonly Snapshot[] | null, look: WorldLook, region: number, year: number, wall: number): CityNow | null {
    const key = `${map.version}|${stamp}|${region}|${snaps?.length ?? -1}`
    if (key === this.key && wall - this.at < RECORD_EVERY_MS) {
      return this.now
    }
    this.key = key
    this.at = wall
    const s = cityWorldOf({ map, detail, snaps })
    const city = cityOn(s, region)
    if (city === undefined) {
      this.now = null
      return null
    }
    const record = closerCityOf(look, s, city, year, familyOf(look))
    this.now = { city, record, name: cityName(s.seed, s.civ, city), card: cardOf(map, s, city, record.cause, year) }
    return this.now
  }

  clear(): void {
    this.key = ''
    this.now = null
  }
}

function cardOf(map: WorldMap, s: WorldState, city: City, cause: number, year: number): CityCardView {
  const name = cityName(s.seed, s.civ, city)
  if (city.diedAt >= 0) {
    const facts = [`${CITY_COPY.fell} ${sinceText(year - city.diedAt)} ${CITY_COPY.ago}`, CAUSE_NAMES[cause] ?? ''].filter((t) => t !== '')
    return { name: CITY_COPY.ruinsOf(name), facts: facts.join(' · '), tip: CITY_COPY.rowTip }
  }
  const capital = s.countries.some((c) => c.ended < 0 && c.capital === city.id)
  const country = countryNameOf(map, city.country)
  const facts = [`${sunsWords(city.size * 1e6)} ${CITY_COPY.people}`, `${CITY_COPY.founded} ${sinceText(year - city.founded)} ${CITY_COPY.ago}`, country === '' ? '' : capital ? CITY_COPY.capitalOf(country) : country].filter((t) => t !== '')
  const holder = countryOf(map, city.country)
  return { name, facts: facts.join(' · '), tip: CITY_COPY.rowTip, hex: holder === undefined || holder.ended >= 0 ? undefined : countryHex(holder.colour) }
}
