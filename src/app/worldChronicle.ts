import { WORLD_COUNTRY_COLUMNS, WORLD_COUNTRY_NAMES, WORLD_LOG_COLUMNS } from '../features/worlds/frame'
import { STAGE } from '../systems/civ/config'
import { LOG } from '../systems/world/config'
import type { WorldEventIcon } from '../ui/worldIcons'

/* A home world's chronicle in the look-back (LB-124 W4b, design 6.2 and 7): the world's own log read as a few pictures. Each log kind is decoded by how the world writes it (systems/world: who is `a`, who is `b`, what `region` holds). A war and the peace that ends it are one picture; the leap (the stage row into the stars or home) and the end of the world's story get their own pictures; ordinary city foundings, towns taken and the other stage rows are left out (the stage blocks show those). The log holds no spaceport, wonder or impact rows, so those have no picture. A change of the land (LB-132) is a picture of its own, and so is a country that fell with its land. */
export type ChronicleKind = 'war' | 'greatWar' | 'civilWar' | 'peace' | 'union' | 'breakaway' | 'collapse' | 'fall' | 'conquest' | 'firstCity' | 'capital' | 'plague' | 'famine' | 'worldGov' | 'leap' | 'ended' | 'land' | 'countryFell'

export interface ChronicleItem {
  key: string
  kind: ChronicleKind
  icon: WorldEventIcon
  year: number
  /* Higher wins a place when pictures would collide. */
  rank: number
  text: string
}

export interface ChronicleNames {
  country(id: number): string
  city(id: number): string
  /* The town on a region, '' for none. */
  cityAt(region: number): string
}

/* Most important first: a world government, the Fall, a collapse, a conquest, unions, breakaways and the first city, plague and famine and great wars, civil wars, a moved capital, a war, a peace. */
export const CHRONICLE_RANK: Readonly<Record<ChronicleKind, number>> = {
  worldGov: 10,
  ended: 10,
  leap: 8,
  fall: 9,
  collapse: 8,
  conquest: 7,
  union: 6,
  breakaway: 6,
  firstCity: 6,
  land: 6,
  countryFell: 6,
  plague: 5,
  famine: 5,
  greatWar: 5,
  civilWar: 4,
  capital: 3,
  war: 2,
  peace: 1,
}

const ICON: Readonly<Record<ChronicleKind, WorldEventIcon>> = {
  war: 'war',
  greatWar: 'war',
  civilWar: 'war',
  peace: 'peace',
  union: 'union',
  breakaway: 'breakaway',
  collapse: 'collapse',
  fall: 'fall',
  conquest: 'conquest',
  firstCity: 'firstCity',
  capital: 'capital',
  plague: 'plague',
  famine: 'famine',
  worldGov: 'worldGov',
  leap: 'leap',
  ended: 'ended',
  land: 'land',
  countryFell: 'countryFell',
}

const WAR_WORD: Readonly<Record<string, string>> = { war: 'War', greatWar: 'Great war', civilWar: 'Civil war' }

const near = (names: ChronicleNames, region: number): string => {
  const town = region >= 0 ? names.cityAt(region) : ''
  return town === '' ? '' : ` near ${town}`
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

function itemOf(kind: ChronicleKind, year: number, a: number, b: number, text: string): ChronicleItem {
  return { key: `${year}:${kind}:${a}:${b}`, kind, icon: ICON[kind], year, rank: CHRONICLE_RANK[kind], text }
}

/* The land changed: `towns` lost and `regions` given up, either or neither (a change of class, wet or bare alone writes a row too). */
function landText(towns: number, regions: number): string {
  const lost = [towns > 0 ? `${plural(towns, 'town', 'towns')} lost` : '', regions > 0 ? `${plural(regions, 'region', 'regions')} given up` : ''].filter((part) => part !== '')
  return lost.length === 0 ? 'The land changed' : `The land changed: ${lost.join(', ')}`
}

/* The countries the land took (LB-132): the model sets the cause countryFell on the country and writes no log row for it, so they are read from the country table (WORLD_COUNTRY_NAMES order). */
function fallenOf(countries: Float64Array, names: ChronicleNames): ChronicleItem[] {
  const id = WORLD_COUNTRY_NAMES.indexOf('id')
  const ended = WORLD_COUNTRY_NAMES.indexOf('ended')
  const cause = WORLD_COUNTRY_NAMES.indexOf('cause')
  const out: ChronicleItem[] = []
  for (let o = 0; o + WORLD_COUNTRY_COLUMNS <= countries.length; o += WORLD_COUNTRY_COLUMNS) {
    if (countries[o + ended] >= 0 && countries[o + cause] === LOG.countryFell) {
      const a = countries[o + id]
      out.push(itemOf('countryFell', countries[o + ended], a, -1, `${names.country(a) || 'a country'} fell: its land could no longer be lived on`))
    }
  }
  return out
}

/* The log rows (year, kind, a, b, region) as chronicle items, oldest first, and with the country table the countries that fell with their land among them. */
export function chronicleOf(log: Float64Array, names: ChronicleNames, countries?: Float64Array): ChronicleItem[] {
  const out: ChronicleItem[] = []
  const open = new Map<number, number>()
  const pair = (a: number, b: number): number => Math.min(a, b) * 256 + Math.max(a, b)
  const c = (id: number): string => names.country(id) || 'a country'
  for (let o = 0; o + WORLD_LOG_COLUMNS <= log.length; o += WORLD_LOG_COLUMNS) {
    const year = log[o]
    const kind = log[o + 1]
    const a = log[o + 2]
    const b = log[o + 3]
    const region = log[o + 4]
    switch (kind) {
      case LOG.warBegun:
      case LOG.greatWar:
      case LOG.civilWar: {
        const k: ChronicleKind = kind === LOG.greatWar ? 'greatWar' : kind === LOG.civilWar ? 'civilWar' : 'war'
        open.set(pair(a, b), out.length)
        out.push(itemOf(k, year, a, b, `${WAR_WORD[k]}: ${c(a)} against ${c(b)}`))
        break
      }
      case LOG.warEnded: {
        const at = open.get(pair(a, b))
        const result = region > 0 ? `${c(a)} came out ahead` : 'neither side gained'
        if (at !== undefined) {
          open.delete(pair(a, b))
          const war = out[at]
          out[at] = { ...war, text: `${war.text}; ${plural(Math.max(1, Math.round(year - war.year)), 'year', 'years')}, ${result}` }
        } else {
          out.push(itemOf('peace', year, a, b, `Peace between ${c(a)} and ${c(b)}: ${result}`))
        }
        break
      }
      case LOG.founded:
        if (b >= 0) {
          out.push(itemOf('breakaway', year, a, b, `${c(a)} broke away from ${c(b)}`))
        }
        break
      case LOG.breakup:
        out.push(itemOf('breakaway', year, b, a, `${c(b)} broke away from ${c(a)}`))
        break
      case LOG.uprising:
        out.push(itemOf('breakaway', year, a, b, `${c(a)} rose against ${c(b)}`))
        break
      case LOG.union:
        out.push(itemOf('union', year, a, b, `${c(b)} joined ${c(a)}`))
        break
      case LOG.unionFormed:
        out.push(itemOf('union', year, a, b, `${c(b)} joined to make ${c(a)}`))
        break
      case LOG.conquest:
        out.push(itemOf('conquest', year, a, b, `${c(a)} conquered ${c(b)}`))
        break
      case LOG.collapse:
        out.push(itemOf('collapse', year, a, b, `${c(a)} collapsed into ${plural(b + 1, 'piece', 'pieces')}`))
        break
      case LOG.fall:
        out.push(itemOf('fall', year, a, b, `The Fall: ${plural(b, 'country', 'countries')} ended, ${plural(a, 'town', 'towns')} left in ruins`))
        break
      case LOG.stage:
        if (a === STAGE.starfaring || a === STAGE.inward) {
          const k = itemOf('leap', year, a, b, a === STAGE.starfaring ? 'The leap: they went to the stars' : 'The leap: they chose to stay home')
          out.push(a === STAGE.inward ? { ...k, icon: 'stay' } : k)
        }
        break
      case LOG.ended:
        out.push(itemOf('ended', year, a, b, 'Their world’s story ended'))
        break
      case LOG.worldGov:
        out.push(itemOf('worldGov', year, a, b, `${c(a)}: one government for the whole world`))
        break
      case LOG.firstCity:
        out.push(itemOf('firstCity', year, a, -1, `The first city: ${names.city(a) || 'a town'}`))
        break
      case LOG.capitalMoved:
        out.push(itemOf('capital', year, a, region, `${c(a)} moved its capital${near(names, region).replace(' near ', ' to ')}`))
        break
      case LOG.plague:
        out.push(itemOf('plague', year, -1, region, `Plague broke out${near(names, region)}`))
        break
      case LOG.famine:
        out.push(itemOf('famine', year, -1, region, `Famine${near(names, region)}`))
        break
      case LOG.landChanged:
        out.push(itemOf('land', year, a, b, landText(a, b)))
        break
    }
  }
  if (countries === undefined) {
    return out
  }
  const fallen = fallenOf(countries, names)
  return fallen.length === 0 ? out : [...out, ...fallen].sort((p, q) => p.year - q.year)
}
