import { HEADS, isBlocked, MIDS, TAILS } from '../../names/generate'
import { hash32 } from '../../sim/rng'
import { ERA, FORM, PURPOSE } from './config'
import type { Land } from './land'
import type { City, Country } from './types'

/* Names are derived, never stored (design 7): a per-civ language picks a few syllables from the game's name lists, so one people's countries and cities sound related. */
const LANG_SALT = 0x776c6e67
const COUNTRY_SALT = 0x77636e74
const CITY_SALT = 0x77637479

interface Language {
  heads: string[]
  mids: string[]
  tails: string[]
  /* Words handed out so far, by kind and id; ids are named in order, so a name never depends on which were asked first. */
  countries: string[]
  cities: string[]
  usedCountries: Set<string>
  usedCities: Set<string>
}

const languages = new Map<number, Language>()

function pick(list: readonly string[], seed: number, count: number): string[] {
  const out: string[] = []
  for (let k = 0; out.length < count && k < count * 8; k++) {
    const s = list[hash32(seed, k) % list.length]
    if (!out.includes(s)) {
      out.push(s)
    }
  }
  return out
}

function languageOf(seed: number, civ: number): Language {
  const key = hash32(hash32(seed, LANG_SALT), civ)
  let lang = languages.get(key)
  if (lang === undefined) {
    lang = { heads: pick(HEADS, key, 7), mids: pick(MIDS, key + 1, 6), tails: pick(TAILS, key + 2, 7), countries: [], cities: [], usedCountries: new Set(), usedCities: new Set() }
    languages.set(key, lang)
  }
  return lang
}

function word(lang: Language, used: Set<string>, h0: number): string {
  let fallback = ''
  for (let attempt = 0; attempt < 24; attempt++) {
    let h = hash32(h0, attempt)
    const head = lang.heads[h % lang.heads.length]
    h = Math.floor(h / lang.heads.length)
    const long = attempt >= 8 || h % 3 === 0
    h = Math.floor(h / 3)
    const mid = long ? lang.mids[h % lang.mids.length] : ''
    h = Math.floor(h / lang.mids.length)
    const name = head + mid + lang.tails[h % lang.tails.length]
    if (isBlocked(name)) {
      continue
    }
    fallback = fallback === '' ? name : fallback
    if (!used.has(name)) {
      used.add(name)
      return name
    }
  }
  return fallback === '' ? lang.heads[0] + lang.tails[0] : fallback
}

function nth(lang: Language, list: string[], used: Set<string>, salt: number, seed: number, id: number): string {
  while (list.length <= id) {
    list.push(word(lang, used, hash32(hash32(seed, salt), list.length)))
  }
  return list[id]
}

/* The bare root of a country's name, "Avar": from its root id, so a revived culture takes its old name back. */
export function countryRoot(seed: number, civ: number, root: number): string {
  const lang = languageOf(seed, civ)
  return nth(lang, lang.countries, lang.usedCountries, COUNTRY_SALT, seed, root)
}

/* A named union's root, "Avar-Somi". */
export function unionRoot(seed: number, civ: number, c: Country): string {
  return c.partner >= 0 ? `${countryRoot(seed, civ, c.root)}-${countryRoot(seed, civ, c.partner)}` : countryRoot(seed, civ, c.root)
}

/* The country's name with its government's form (design 4.6, for names only): by era, size and openness; a union of near-equals takes both names, and the world government its own form. */
export function countryName(seed: number, civ: number, c: Country, era: number): string {
  const n = countryRoot(seed, civ, c.root)
  if (c.form === FORM.world) {
    return era >= ERA.mega ? `${n} Concord` : `World Government of ${n}`
  }
  if (c.form === FORM.union) {
    const pair = unionRoot(seed, civ, c)
    return era <= ERA.villages ? `${pair} Confederacy` : era === ERA.kingdoms ? `Realm of ${pair}` : era <= ERA.industrial ? `${pair} Union` : `${pair} Federation`
  }
  const small = c.regions <= 3
  const open = c.open >= 0.5
  if (era <= ERA.villages) {
    return small ? `${n} Clans` : `Chiefdom of ${n}`
  }
  if (era === ERA.kingdoms) {
    return small ? `City of ${n}` : c.regions >= 8 ? `${n} Empire` : `Kingdom of ${n}`
  }
  if (era <= ERA.industrial) {
    if (small) {
      return open ? `${n} Republic` : `Principality of ${n}`
    }
    return open ? `Republic of ${n}` : `${n} Empire`
  }
  if (era <= ERA.interstellar) {
    return small ? `${n} Republic` : `${n} Federation`
  }
  return c.aggr > 0.5 ? `${n} Directorate` : `${n} Concord`
}

/* A city's name: a root, with a site form for some ("Port Kel", "Fort Ulo", "Mount Ser"). */
export function cityName(seed: number, civ: number, city: City): string {
  const lang = languageOf(seed, civ)
  const root = nth(lang, lang.cities, lang.usedCities, CITY_SALT, seed, city.id)
  const form = hash32(city.id, CITY_SALT) % 3 === 0
  if (form && city.origin === PURPOSE.port) {
    return `Port ${root}`
  }
  if (form && city.origin === PURPOSE.fortress) {
    return `Fort ${root}`
  }
  if (form && city.origin === PURPOSE.mining) {
    return `Mount ${root}`
  }
  return root
}

/* A region's plain name for sentences: its strongest feature and where it lies. */
export function regionName(land: Land, r: number): string {
  const lat = land.lat[r]
  const side = lat > 0.6 ? 'northern ' : lat < -0.6 ? 'southern ' : ''
  if (land.river[r] > 0.08) {
    return `the ${side}river lands`
  }
  if (land.rough[r] > 0.5) {
    return `the ${side}highlands`
  }
  if (land.coast[r] > 0.5) {
    return `the ${side}coast`
  }
  if (land.fert[r] > 0.6) {
    return `the ${side}plains`
  }
  return `the ${side}frontier`
}
