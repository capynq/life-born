import { STAGE } from '../systems/civ/config'
import { LOG } from '../systems/world/config'
import type { BuiltWorld } from '../systems/world/classes'
import { cityName, countryName, regionName } from '../systems/world/names'
import { cityById } from '../systems/world/state'
import type { WorldState } from '../systems/world/types'

const STAGE_LINE: Record<number, string> = {
  [STAGE.rising]: 'Minds rose on this world.',
  [STAGE.settled]: 'The first farms were sown.',
  [STAGE.worldwide]: 'Cities and machines spread across the world.',
  [STAGE.spacefaring]: 'The space age began.',
  [STAGE.starfaring]: 'They left for the stars.',
  [STAGE.inward]: 'They chose to stay home.',
}

export function nameOf(s: WorldState, id: number): string {
  const c = s.countries[id]
  return c === undefined ? 'a lost people' : countryName(s.seed, s.civ, c, s.era)
}

function placeOf(world: BuiltWorld, s: WorldState, region: number): string {
  for (let i = s.cities.length - 1; i >= 0; i--) {
    const c = s.cities[i]
    if (c.region === region) {
      return cityName(s.seed, s.civ, c)
    }
  }
  return region >= 0 ? regionName(world.land, region) : 'the wilds'
}

/* One log row as a plain sentence in mixed case, from real state: names are derived from ids. */
export function sentence(world: BuiltWorld, s: WorldState, row: readonly number[]): string {
  const [, kind, a, b, region] = row
  switch (kind) {
    case LOG.founded:
      return b >= 0 ? `${nameOf(s, a)} broke away from ${nameOf(s, b)}.` : `${nameOf(s, a)} rose at ${placeOf(world, s, region)}.`
    case LOG.warBegun:
      return `${nameOf(s, a)} went to war with ${nameOf(s, b)}.`
    case LOG.greatWar:
      return `A great war: ${nameOf(s, a)} against ${nameOf(s, b)}.`
    case LOG.civilWar:
      return `Civil war: ${nameOf(s, b)} rose against ${nameOf(s, a)}.`
    case LOG.warEnded:
      return region > 0 ? `${nameOf(s, a)} won ${region === 1 ? 'a province' : `${region} provinces`} from ${nameOf(s, b)}.` : `${nameOf(s, a)} and ${nameOf(s, b)} made peace on the old lines.`
    case LOG.conquest:
      return `${nameOf(s, a)} conquered ${nameOf(s, b)}.`
    case LOG.cityTaken:
      return `${nameOf(s, a)} took ${placeOf(world, s, region)} from ${nameOf(s, b)}.`
    case LOG.firstCity: {
      const city = cityById(s, a)
      return `The first town, ${city === undefined ? placeOf(world, s, region) : cityName(s.seed, s.civ, city)}, was built.`
    }
    case LOG.razed:
      return `${nameOf(s, a)} razed ${placeOf(world, s, region)}; only ruins are left.`
    case LOG.capitalMoved:
      return `${nameOf(s, a)} moved its capital to ${placeOf(world, s, region)}.`
    case LOG.stage:
      return b > a && a !== STAGE.ended ? `Their world fell back to ${a <= STAGE.settled ? 'farming' : 'the city age'}.` : (STAGE_LINE[a] ?? '')
    case LOG.farming:
      return `Farming began in ${regionName(world.land, region)}.`
    case LOG.ended:
      return 'The last of them is gone; only ruins remain.'
    case LOG.union:
      return `${nameOf(s, a)} absorbed ${nameOf(s, b)} in peace.`
    case LOG.unionFormed:
      return `${nameOf(s, b)} joined as an equal: ${nameOf(s, a)} was formed.`
    case LOG.breakup:
      return `${nameOf(s, b)} left ${nameOf(s, a)}.`
    case LOG.worldGov:
      return `${b} nations became one: ${nameOf(s, a)}.`
    case LOG.plague:
      return `Plague broke out in ${placeOf(world, s, region)}.`
    case LOG.plagueEnded:
      return `The plague passed after reaching ${a === 1 ? 'one province' : `${a} provinces`}.`
    case LOG.famine:
      return `The harvests failed around ${placeOf(world, s, region)}.`
    case LOG.famineEnded:
      return `The famine eased after striking ${a === 1 ? 'one province' : `${a} provinces`}.`
    case LOG.fall:
      return `The Fall: ${a} towns fell to ruin and ${b === 1 ? 'the last country' : `all ${b} countries`} ended.`
    case LOG.collapse:
      return `The boom broke: ${nameOf(s, a)} shattered into ${b + 1} parts.`
    case LOG.rise:
      return `${nameOf(s, a)} rose at ${placeOf(world, s, region)}.`
    case LOG.uprising:
      return `An uprising: ${nameOf(s, a)} rose against ${nameOf(s, b)}.`
    default:
      return ''
  }
}

const ERA_NAMES = ['camps', 'villages', 'kingdoms', 'early modern', 'industrial', 'space age', 'interstellar', 'megastructures']

export function eraText(era: number): string {
  return ERA_NAMES[era] ?? ''
}

const GROUP = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export function yearsText(years: number): string {
  if (years >= 1e9) {
    return `${(years / 1e9).toFixed(2)} billion years`
  }
  if (years >= 1e6) {
    return `${(years / 1e6).toFixed(years >= 1e8 ? 0 : 2)} million years`
  }
  return `${GROUP.format(years)} years`
}

export function rateText(yps: number): string {
  if (yps >= 1e6) {
    return `${(yps / 1e6).toFixed(yps >= 1e7 ? 0 : 2)} Myr/s`
  }
  if (yps >= 1e3) {
    return `${GROUP.format(yps / 1e3)} kyr/s`
  }
  return `${GROUP.format(yps)} yr/s`
}

export function peopleText(units: number): string {
  const n = units * 1e6
  if (n >= 1e9) {
    return `${(n / 1e9).toFixed(1)} billion`
  }
  if (n >= 1e6) {
    return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)} million`
  }
  return GROUP.format(n)
}

export function agoText(years: number): string {
  if (years < 1) {
    return 'this year'
  }
  return `${yearsText(Math.floor(years)).replace(/^1 years$/, '1 year')} ago`
}
