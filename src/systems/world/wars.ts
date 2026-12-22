import { LOG, NO_CITY, NONE, PURPOSE, RUIN, SALT, WAR_KIND, WORLD } from './config'
import { ruin } from './cities'
import { canFound, checkCapitals, endCountry, foundCountry, setOwner } from './countries'
import { hopsFrom, type Land } from './land'
import { atWar, borders, busy, SLOTS } from './borders'
import { attackerOf } from './side'
import { addLog, cityById, draw, regionDraw, regionDraws } from './state'
import type { CivVars, War, WorldState } from './types'

const front = new Int16Array(WORLD.regions)
const frontTo = new Uint8Array(WORLD.regions)
const score = new Float64Array(WORLD.regions)

/* The best pair to fight, by border x aggression x balance x keyed noise (design 4.4), skipping pairs already at war; or -1. */
function pickPair(s: WorldState, n: number, year: number, salt: number, skipBusy: boolean): number {
  const pairLen = s.cache.pairLen
  const ids = s.cache.ids
  let best = -1
  let bestScore = 0
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const len = pairLen[i * SLOTS + j]
      if (len <= 0) {
        continue
      }
      const a = s.countries[ids[i]]
      const b = s.countries[ids[j]]
      if (atWar(s, a.id, b.id) || (skipBusy && (busy(s, a.id) || busy(s, b.id)))) {
        continue
      }
      const total = a.strength + b.strength
      const balance = total > 0 ? 1 - Math.abs(a.strength - b.strength) / total : 0.5
      const score = len * (a.aggr + b.aggr) * (0.2 + balance) * (0.5 + draw(s, a.id * 256 + b.id, year, salt))
      if (score > bestScore) {
        bestScore = score
        best = a.id * 256 + b.id
      }
    }
  }
  return best
}

export function startWar(s: WorldState, land: Land, era: number, pair: number, kind: number, year: number, end: number): void {
  const a = Math.floor(pair / 256)
  const b = pair % 256
  const w: War = { a, b, kind, start: year, end, gainedA: 0, gainedB: 0, fellA: 0, fellB: 0, push: -1, pushAt: -1, fought: -1, attacker: attackerOf(s, a, b, kind) }
  /* The war clock starts with the first war: no war tick can fall before it. */
  if (s.wars.length === 0) {
    s.warAt = year
  }
  s.wars.push(w)
  w.fought = contested(s, land, w, era, year)
  addLog(s, year, kind === WAR_KIND.border ? LOG.warBegun : kind === WAR_KIND.great ? LOG.greatWar : LOG.civilWar, a, b)
}

/* The world's own border wars: a hazard of rate(era) x (0.5 + T) x the mean summed aggression of bordering pairs per year. */
export function maybeBorderWar(s: WorldState, land: Land, v: CivVars, dt: number, year: number): void {
  const rate = WORLD.warRate[v.era]
  if (rate <= 0 || dt <= 0 || s.wars.length >= WORLD.warsAlive) {
    return
  }
  const u = draw(s, 0, year, SALT.war)
  if (u >= 1 - Math.exp(-rate * dt * (0.5 + v.T) * 2)) {
    return
  }
  const b = borders(s, land, v.era)
  const n = b.bordersN
  const pairLen = b.pairLen
  const ids = b.ids
  let sum = 0
  let pairs = 0
  for (let k = 0; k < n * SLOTS; k++) {
    if (pairLen[k] > 0) {
      sum += s.countries[ids[Math.floor(k / SLOTS)]].aggr + s.countries[ids[k % SLOTS]].aggr
      pairs++
    }
  }
  if (pairs === 0) {
    return
  }
  const hazard = rate * dt * (0.5 + v.T) * (sum / pairs)
  if (u >= 1 - Math.exp(-hazard)) {
    return
  }
  const pair = pickPair(s, n, year, SALT.warPick, true)
  if (pair < 0) {
    return
  }
  const span = WORLD.warYears[v.era]
  startWar(s, land, v.era, pair, WAR_KIND.border, year, year + Math.round(span[0] + (span[1] - span[0]) * draw(s, pair, year, SALT.warLen)))
}

/* With one country, the civ's war is a civil war: the regions farthest from the capital, by culture first, rise as the old culture's country. */
export function civilSplit(s: WorldState, land: Land, era: number, year: number): number {
  const c = s.countries.find((x) => x.ended < 0)
  const capital = c === undefined ? -1 : cityById(s, c.capital)?.region ?? -1
  if (c === undefined || capital < 0 || !canFound(s)) {
    return -1
  }
  const hops = hopsFrom(land, capital, WORLD.seaReach[era])
  const held = land.habList.filter((r) => s.owner[r] === c.id)
  if (held.length < 2) {
    return -1
  }
  const order = held.slice().sort((x, y) => (s.culture[y] !== c.id ? 1 : 0) - (s.culture[x] !== c.id ? 1 : 0) || hops[y] - hops[x] || x - y)
  const take = order.slice(0, Math.max(1, Math.floor(held.length * 0.4)))
  const first = take[0]
  const root = s.culture[first] !== c.id && s.culture[first] !== NONE ? s.countries[s.culture[first]].root : -1
  const seat = s.city[first] !== NO_CITY ? s.city[first] : -1
  const rebel = foundCountry(s, first, seat, year, c.id, root)
  for (const r of take.slice(1)) {
    setOwner(s, r, rebel.id)
  }
  checkCapitals(s, year)
  return c.id * 256 + rebel.id
}

/* The civ's war pattern (a great war): the top two bordering pairs fight until the pattern ends; with one country, a civil war. */
export function greatWar(s: WorldState, land: Land, v: CivVars, year: number, end: number): void {
  let n = borders(s, land, v.era).bordersN
  if (n === 1) {
    const pair = civilSplit(s, land, v.era, year)
    if (pair >= 0) {
      startWar(s, land, v.era, pair, WAR_KIND.civil, year, end)
    }
    return
  }
  for (let k = 0; k < 2 && s.wars.length < WORLD.warsAlive; k++) {
    const pair = pickPair(s, n, year, SALT.great + k, false)
    if (pair < 0) {
      return
    }
    startWar(s, land, v.era, pair, WAR_KIND.great, year, end)
    n = borders(s, land, v.era).bordersN
  }
}

/* How hard a front region is to take for `att`: advantage squared over defence, a fortress doubling it. */
function pressure(s: WorldState, land: Land, r: number, att: number, def: number): number {
  const sa = s.countries[att].strength
  const sd = s.countries[def].strength
  const adv = sa + sd > 0 ? sa / (sa + sd) : 0.5
  const fort = s.city[r] !== NO_CITY && cityById(s, s.city[r])?.purpose === PURPOSE.fortress ? 2 : 1
  return (adv * adv) / (land.defence[r] * fort)
}

function take(s: WorldState, w: War, r: number, to: number, year: number): void {
  const from = s.owner[r]
  const cityId = s.city[r]
  const city = cityId === NO_CITY ? undefined : cityById(s, cityId)
  if (city !== undefined && s.countries[from].capital === city.id) {
    if (from === w.a) {
      w.fellA = 1
    } else {
      w.fellB = 1
    }
  }
  setOwner(s, r, to)
  s.devast[r] = Math.min(1, s.devast[r] + WORLD.devastHit)
  s.pop[r] *= WORLD.popHit
  s.takenAt[r] = year
  w.push = r
  w.pushAt = year
  if (to === w.a) {
    w.gainedA++
  } else {
    w.gainedB++
  }
  if (city !== undefined) {
    addLog(s, year, LOG.cityTaken, to, from, r)
    if (draw(s, r, year, SALT.sack) < WORLD.sack[s.era]) {
      ruin(s, city, year, RUIN.war)
      addLog(s, year, LOG.razed, to, from, r)
    }
  }
}

/* Whether region r borders `other` by land, or by a sea link within the era's reach: the war front's rule. */
function facesEnemy(s: WorldState, land: Land, r: number, other: number, sea: number): boolean {
  const owner = s.owner
  const eTo = land.eTo
  for (let e = land.eStart[r], end = land.eStart[r + 1]; e < end; e++) {
    if (owner[eTo[e]] === other) {
      return true
    }
  }
  const sTo = land.sTo
  const sDist = land.sDist
  for (let e = land.sStart[r], end = land.sStart[r + 1]; e < end; e++) {
    if (sDist[e] <= sea && owner[sTo[e]] === other) {
      return true
    }
  }
  return false
}

/* Marks every region on a live war's front with 1 (for views; reads only). */
export function frontRegions(s: WorldState, land: Land, out: Uint8Array): void {
  out.fill(0)
  const sea = WORLD.seaReach[s.era]
  for (const w of s.wars) {
    for (const r of land.habList) {
      const o = s.owner[r]
      if ((o === w.a || o === w.b) && facesEnemy(s, land, r, o === w.a ? w.b : w.a, sea)) {
        out[r] = 1
      }
    }
  }
}

/* The war's front: each side's regions that face the other, in region order, into `front` and `frontTo` (the side each would pass to); returns how many. */
function collectFront(s: WorldState, land: Land, w: War, era: number): number {
  const sea = WORLD.seaReach[era]
  const owner = s.owner
  const list = land.habList
  const wa = w.a
  const wb = w.b
  let n = 0
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    const o = owner[r]
    if (o !== wa && o !== wb) {
      continue
    }
    const other = o === wa ? wb : wa
    if (facesEnemy(s, land, r, other, sea)) {
      front[n] = r
      frontTo[n++] = other
    }
  }
  return n
}

/* The front region a war is fought over: the one that would be tried first, by the pass's own score (pressure x the keyed draw of `year`), or -1 for an empty front. Reads only, so choosing it moves nothing else. */
function contested(s: WorldState, land: Land, w: War, era: number, year: number): number {
  const n = collectFront(s, land, w, era)
  regionDraws(s, year, SALT.flip + 1)
  let best = -1
  let bestScore = 0
  for (let k = 0; k < n; k++) {
    const value = pressure(s, land, front[k], frontTo[k], s.owner[front[k]]) * regionDraw(front[k])
    if (value > bestScore) {
      bestScore = value
      best = front[k]
    }
  }
  return best
}

/* Whether the region a war is fought over is still on its front with a side that can press on it: a pass with no push then changes nothing. */
function stillFought(s: WorldState, land: Land, w: War, era: number): boolean {
  const r = w.fought ?? -1
  if (r < 0) {
    return false
  }
  const o = s.owner[r]
  if (o !== w.a && o !== w.b) {
    return false
  }
  const other = o === w.a ? w.b : w.a
  return facesEnemy(s, land, r, other, WORLD.seaReach[era]) && pressure(s, land, r, other, o) > 0
}

/* One front pass per war over the years of the tick it was fighting (design 4.4): the front is snapshotted first, then one keyed draw per front region in region order. The region the war is fought over is tried first; when the pass takes it (or it has left the front) the war picks its next from the new front. */
function fight(s: WorldState, land: Land, w: War, era: number, from: number, year: number): void {
  const years = Math.min(year, w.end) - Math.max(from, w.start)
  if (years <= 0) {
    return
  }
  const pushes = Math.floor(years * WORLD.flipPace[era] + draw(s, w.a * 256 + w.b, year, SALT.flip))
  if (pushes === 0 && stillFought(s, land, w, era)) {
    return
  }
  const owner = s.owner
  const n = collectFront(s, land, w, era)
  const target = w.fought ?? -1
  let held = false
  regionDraws(s, year, SALT.flip + 1)
  for (let k = 0; k < n; k++) {
    score[k] = pressure(s, land, front[k], frontTo[k], owner[front[k]]) * regionDraw(front[k])
    if (front[k] === target && score[k] > 0) {
      score[k] = Infinity
      held = true
    }
  }
  for (let p = 0; p < pushes; p++) {
    let best = -1
    for (let k = 0; k < n; k++) {
      if (score[k] > 0 && (best < 0 || score[k] > score[best])) {
        best = k
      }
    }
    if (best < 0) {
      break
    }
    score[best] = 0
    const r = front[best]
    const to = frontTo[best]
    if (s.owner[r] !== to && s.countries[s.owner[r]].ended < 0 && draw(s, r, year, SALT.flip + 2) < WORLD.flip * 4 * pressure(s, land, r, to, s.owner[r]) * land.defence[r]) {
      take(s, w, r, to, year)
      held &&= r !== target
    }
  }
  if (!held) {
    w.fought = contested(s, land, w, era, year)
  }
}

function annex(s: WorldState, land: Land, winner: number, loser: number, year: number): void {
  for (const r of land.habList) {
    if (s.owner[r] === loser) {
      setOwner(s, r, winner)
    }
  }
  endCountry(s, s.countries[loser], year, LOG.conquest)
  addLog(s, year, LOG.conquest, winner, loser)
}

/* Fronts move, then wars past their end make peace: a side whose capital fell is annexed (the stronger side wins when both fell); otherwise the new lines hold. */
export function advanceWars(s: WorldState, land: Land, era: number, from: number, year: number): void {
  if (s.wars.length === 0) {
    return
  }
  for (const w of s.wars) {
    fight(s, land, w, era, from, year)
  }
  checkCapitals(s, year)
  /* The wars that go on, copied only once one has ended. */
  const wars = s.wars
  let left: War[] | null = null
  for (let i = 0; i < wars.length; i++) {
    const w = wars[i]
    const a = s.countries[w.a]
    const b = s.countries[w.b]
    if (year < w.end && a.ended < 0 && b.ended < 0 && a.regions !== 0 && b.regions !== 0) {
      left?.push(w)
      continue
    }
    left ??= wars.slice(0, i)
    if (a.ended >= 0 || b.ended >= 0 || a.regions === 0 || b.regions === 0) {
      const gone = a.ended >= 0 || a.regions === 0 ? a : b
      const other = gone === a ? b : a
      if (gone.ended < 0) {
        endCountry(s, gone, year, LOG.conquest)
        addLog(s, year, LOG.conquest, other.id, gone.id)
      }
      continue
    }
    const aLost = w.fellA === 1 && (w.fellB === 0 || a.strength < b.strength)
    const bLost = w.fellB === 1 && !aLost
    if (aLost) {
      annex(s, land, w.b, w.a, year)
    } else if (bLost) {
      annex(s, land, w.a, w.b, year)
    } else {
      const gainer = w.gainedA >= w.gainedB ? w.a : w.b
      addLog(s, year, LOG.warEnded, gainer, gainer === w.a ? w.b : w.a, Math.abs(w.gainedA - w.gainedB))
    }
  }
  if (left !== null) {
    s.wars = left
  }
}
