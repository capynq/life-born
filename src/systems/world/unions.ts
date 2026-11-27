import { ERA, FORM, LOG, NO_CITY, NONE, PURPOSE, SALT, WORLD } from './config'
import { atWar, borders, busy, SLOTS } from './borders'
import { aliveCount, canFound, capitalRegion, checkCapitals, demoteCapital, endCountry, largestCity, memberCount, newCountry, setMember, setOwner } from './countries'
import { hopsFrom, type Land } from './land'
import { targetCount } from './politics'
import { addLog, cityById, draw } from './state'
import type { City, Country, CivVars, WorldState } from './types'

const pairW = new Float64Array(SLOTS * SLOTS)
const lineHops = new Float64Array(WORLD.countryIds)
const lineCount = new Int32Array(WORLD.countryIds)
const foreign = new Int32Array(WORLD.countryIds)

function crown(c: Country, seat: City | undefined): void {
  c.capital = seat === undefined || seat.diedAt >= 0 ? -1 : seat.id
  if (seat !== undefined && seat.diedAt < 0) {
    seat.purpose = PURPOSE.capital
  }
}

/* Every region of `from` passes to `to` as one member line of a union, from this year. */
function fold(s: WorldState, land: Land, from: Country, to: Country, year: number): void {
  for (const r of land.habList) {
    if (s.owner[r] === from.id) {
      const line = s.member[r] !== NONE ? s.member[r] : from.id
      setOwner(s, r, to.id)
      setMember(s, r, line)
      s.joinedAt[r] = year
    }
  }
  demoteCapital(s, from.capital)
  endCountry(s, from, year, LOG.union)
}

/* Two countries join (design 4.3): the stronger absorbs the weaker; near-equals from the industrial age on form a named union in the stronger's colour, whose capital is the larger of the two. */
function join(s: WorldState, land: Land, a: Country, b: Country, era: number, year: number): void {
  const strong = a.strength > b.strength || (a.strength === b.strength && a.id < b.id) ? a : b
  const weak = strong === a ? b : a
  const equal = era >= ERA.industrial && weak.strength > 0 && strong.strength / weak.strength <= WORLD.unionEqual && s.countries.length < WORLD.countryIds
  if (!equal) {
    fold(s, land, weak, strong, year)
    addLog(s, year, LOG.union, strong.id, weak.id, capitalRegion(s, strong))
    return
  }
  const seatA = cityById(s, strong.capital)
  const seatB = cityById(s, weak.capital)
  const seat = seatB !== undefined && (seatA === undefined || seatB.size > seatA.size) ? seatB : seatA
  const u = newCountry(s, -1, year, strong.id, strong.root)
  u.form = FORM.union
  u.partner = weak.root
  u.colour = strong.colour
  u.aggr = (strong.aggr + weak.aggr) / 2
  u.open = (strong.open + weak.open) / 2
  fold(s, land, strong, u, year)
  fold(s, land, weak, u, year)
  crown(u, seat)
  checkCapitals(s, year)
  addLog(s, year, LOG.unionFormed, u.id, weak.id, capitalRegion(s, u))
}

/* Peaceful unions: 0.6 per century x K x the count's excess over N*, the pair drawn among bordering countries at peace, weighted by openness. */
export function maybeUnion(s: WorldState, land: Land, v: CivVars, dt: number, year: number): void {
  const n = aliveCount(s)
  const excess = n - targetCount(v.K, v.era)
  if (dt <= 0 || excess <= 0 || v.era < ERA.villages || v.era > ERA.space) {
    return
  }
  if (draw(s, 2, year, SALT.union) >= 1 - Math.exp(-WORLD.unionRate * v.K * excess * dt)) {
    return
  }
  const b = borders(s, land, v.era)
  const slots = b.bordersN
  const ids = b.ids
  const pairLen = b.pairLen
  let total = 0
  for (let i = 0; i < slots; i++) {
    for (let j = i + 1; j < slots; j++) {
      const a = s.countries[ids[i]]
      const b = s.countries[ids[j]]
      const settled = year - a.founded >= WORLD.unionGrace && year - b.founded >= WORLD.unionGrace
      const w = settled && pairLen[i * SLOTS + j] > 0 && !atWar(s, a.id, b.id) && !busy(s, a.id) && !busy(s, b.id) ? a.open * b.open : 0
      pairW[i * SLOTS + j] = w
      total += w
    }
  }
  if (total <= 0) {
    return
  }
  let goal = draw(s, 3, year, SALT.unionPick) * total
  for (let i = 0; i < slots; i++) {
    for (let j = i + 1; j < slots; j++) {
      const w = pairW[i * SLOTS + j]
      goal -= w
      if (w > 0 && goal < 0) {
        join(s, land, s.countries[ids[i]], s.countries[ids[j]], v.era, year)
        return
      }
    }
  }
}

/* The world government (design 4.3): from the space age, with K at worldK or more and worldMax countries or fewer, once a century every country merges into one, whose capital moves to the largest city. */
export function maybeWorldGov(s: WorldState, land: Land, v: CivVars, dt: number, year: number): void {
  const n = aliveCount(s)
  if (dt <= 0 || n < 2 || n > WORLD.worldMax || v.era < ERA.space || v.K < WORLD.worldK || s.wars.length > 0 || s.countries.length >= WORLD.countryIds) {
    return
  }
  if (draw(s, 4, year, SALT.union) >= 1 - Math.exp(-WORLD.worldRate * dt)) {
    return
  }
  const alive = s.countries.filter((c) => c.ended < 0).sort((a, b) => b.strength - a.strength || a.id - b.id)
  const first = alive[0]
  const g = newCountry(s, -1, year, first.id, first.root)
  g.form = FORM.world
  g.colour = first.colour
  for (const c of alive) {
    fold(s, land, c, g, year)
  }
  crown(g, largestCity(s, g.id))
  checkCapitals(s, year)
  addLog(s, year, LOG.worldGov, g.id, alive.length, capitalRegion(s, g))
}

/* A union breaks up (design 4.3, the break-ups): at breakupRate per century x (1 - K) x (T + 0.2) for each union, the union with the most member regions loses its most distant member line, which rises again under its old name. */
export function maybeBreakup(s: WorldState, land: Land, v: CivVars, dt: number, year: number, force = false): number {
  if (dt <= 0 || !canFound(s) || v.era < ERA.villages || v.era > ERA.space) {
    return -1
  }
  const u = force ? 0 : draw(s, 5, year, SALT.breakup)
  const rate = WORLD.breakupRate * (1 - v.K) * (v.T + 0.2) * dt
  if ((!force && u >= 1 - Math.exp(-rate * WORLD.countriesAlive)) || memberCount(s) === 0) {
    return -1
  }
  foreign.fill(0)
  for (const r of land.habList) {
    const o = s.owner[r]
    const m = s.member[r]
    if (o !== NONE && m !== NONE && m !== o) {
      foreign[o]++
    }
  }
  let union: Country | undefined
  let unionLines = 0
  let unions = 0
  for (const c of s.countries) {
    if (c.ended >= 0) {
      continue
    }
    const lines = foreign[c.id]
    unions += lines > 0 ? 1 : 0
    if (lines > unionLines) {
      union = c
      unionLines = lines
    }
  }
  if (union === undefined) {
    return -1
  }
  if (!force && u >= 1 - Math.exp(-rate * unions)) {
    return -1
  }
  const seatRegion = capitalRegion(s, union)
  const hops = seatRegion < 0 ? null : hopsFrom(land, seatRegion, WORLD.seaReach[v.era])
  const home = seatRegion < 0 ? NONE : s.member[seatRegion]
  lineHops.fill(0)
  lineCount.fill(0)
  for (const r of land.habList) {
    const m = s.member[r]
    if (s.owner[r] === union.id && m !== NONE && m !== home) {
      lineHops[m] += hops === null ? 1 : Math.min(hops[r], 64)
      lineCount[m]++
    }
  }
  let line = -1
  for (let m = 0; m < WORLD.countryIds; m++) {
    if (lineCount[m] > 0 && (line < 0 || lineHops[m] / lineCount[m] > lineHops[line] / lineCount[line])) {
      line = m
    }
  }
  if (line < 0) {
    return -1
  }
  let seat = -1
  let seatSize = -1
  for (const r of land.habList) {
    if (s.owner[r] === union.id && s.member[r] === line) {
      const size = s.city[r] === NO_CITY ? -1 : (cityById(s, s.city[r])?.size ?? -1)
      if (seat < 0 || size > seatSize) {
        seat = r
        seatSize = size
      }
    }
  }
  const free = newCountry(s, s.city[seat] === NO_CITY ? -1 : s.city[seat], year, union.id, s.countries[line].root)
  for (const r of land.habList) {
    if (s.owner[r] === union.id && s.member[r] === line) {
      setOwner(s, r, free.id)
    }
  }
  checkCapitals(s, year)
  addLog(s, year, LOG.breakup, union.id, free.id, seat)
  return free.id
}
