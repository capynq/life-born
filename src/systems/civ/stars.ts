import { BRINK_CAUSE, CIV, KEY, RELATION, SALT, STAGE, TP } from './config'
import { contact } from './contact'
import { pickIndex, unit } from './draws'
import { brink } from './ends'
import { lightDist } from './graph'
import { LAUNCH_KIND, logLaunch } from './launches'
import { PATTERN, PATTERNS } from './patterns'
import { startPattern } from './patternRun'
import { findCluster, queueBreakaway, startCivilWar } from './split'
import { triggerTp } from './turns'
import type { Civ, CivWorld } from './types'
import { driftStar, patternVars, STOCK_START } from './vars'
import { claimLight, emit, isLive, loseLight, pushKey, relationOf } from './world'

const STEP_YEARS = 2_500_000 / 27
const YEARS_PER_UNIT = (CIV.pcPerUnit * CIV.lyPerPc) / CIV.shipC
const MYR = 1e6
const GYR = 1e9

function floors(w: CivWorld, civ: Civ, year: number): void {
  const span = CIV.floorMyr * MYR
  civ.kLowSince = civ.K <= CIV.kFloor ? (civ.kLowSince < 0 ? year : civ.kLowSince) : -1
  civ.pLowSince = civ.P <= CIV.pFloor ? (civ.pLowSince < 0 ? year : civ.pLowSince) : -1
  if ((civ.kLowSince >= 0 && year - civ.kLowSince >= span) || (civ.pLowSince >= 0 && year - civ.pLowSince >= span)) {
    brink(w, civ, year, BRINK_CAUSE.collapse)
  }
  if (civ.stage === STAGE.starfaring && civ.lights <= 2 && civ.peak >= 4) {
    brink(w, civ, year, BRINK_CAUSE.few)
  }
}

function newPattern(w: CivWorld, civ: Civ, year: number, intervalYears: number, linkShare: number): void {
  const v = patternVars(civ, linkShare, year)
  const allowed = civ.stage === STAGE.inward ? 'inward' : 'star'
  const weights = PATTERNS.map((spec) => (spec[allowed] ? spec.odds(v) : 0))
  let rate = 0
  for (const x of weights) {
    rate += x
  }
  if (rate <= 0 || unit(w.seed, civ.id, year, SALT.pattern) >= 1 - Math.exp((-rate * intervalYears) / GYR)) {
    return
  }
  const pid = pickIndex(weights, unit(w.seed, civ.id, year, SALT.patternPick))
  if (pid === PATTERN.breakaway) {
    const cluster = findCluster(w, civ, year)
    if (cluster === null) {
      return
    }
    startPattern(w, civ, pid, year)
    queueBreakaway(w, civ, cluster, year)
    return
  }
  if (pid === PATTERN.civilWar) {
    startCivilWar(w, civ)
  }
  startPattern(w, civ, pid, year)
}

/* A10: R becomes a count of launches (or, below 0, abandons) over the coming interval, each at a keyed year inside it; the fraction carries. */
function scheduleSettling(w: CivWorld, civ: Civ, year: number, intervalYears: number): void {
  if (civ.stage !== STAGE.starfaring || civ.lights === 0) {
    civ.carry = 0
    return
  }
  const perMyr = CIV.settleRate * Math.abs(civ.R) * (1 + Math.min(civ.lights, CIV.settleSat) / CIV.settleSat)
  const sign = civ.R < 0 ? -1 : 1
  if (Math.sign(civ.carry) === -sign) {
    civ.carry = 0
  }
  const due = perMyr * (intervalYears / MYR) + Math.abs(civ.carry)
  const count = Math.floor(due)
  civ.carry = sign * (due - count)
  for (let i = 0; i < count; i++) {
    const at = year + 1 + Math.floor(unit(w.seed, civ.id, year, SALT.launch + i) * Math.max(1, intervalYears - 1))
    pushKey(w, at, sign > 0 ? KEY.launch : KEY.abandon, civ.id, i)
  }
}

/* The civ tier (design 2.2): one update per civ per stride, from the light sums the step tier left since the last one. */
export function civTier(w: CivWorld, civ: Civ, year: number, stride: number): void {
  if (civ.stage !== STAGE.starfaring && civ.stage !== STAGE.inward) {
    return
  }
  const dtMyr = Math.max(0, year - civ.lastTier) / MYR
  civ.lastTier = year
  const n = civ.accN
  const meanStock = n > 0 ? civ.accStock / n : STOCK_START
  const shortShare = n > 0 ? civ.accShort / n : 0
  const linkShare = n > 0 ? Math.min(1, civ.accLinks / (CIV.links * n)) : 0
  civ.accN = 0
  civ.accLinks = 0
  civ.accStock = 0
  civ.accShort = 0
  driftStar(civ, dtMyr, meanStock, shortShare)
  if (civ.pattern === PATTERN.boom && civ.lights > CIV.overreach * civ.K) {
    startPattern(w, civ, PATTERN.overreach, year)
  } else if (civ.pattern === PATTERN.overreach && civ.K <= CIV.kFloor) {
    brink(w, civ, year, BRINK_CAUSE.collapse)
  }
  civ.shortSince = shortShare >= CIV.shortageShare ? (civ.shortSince < 0 ? year : civ.shortSince) : -1
  if (civ.shortSince >= 0 && year - civ.shortSince >= CIV.shortageMyr * MYR) {
    triggerTp(w, civ, TP.shortage, year)
  }
  floors(w, civ, year)
  if (!isLive(civ)) {
    return
  }
  const intervalYears = stride * STEP_YEARS
  if (civ.pattern < 0) {
    newPattern(w, civ, year, intervalYears, linkShare)
  }
  scheduleSettling(w, civ, year, intervalYears)
}

function blocked(w: CivWorld, civ: Civ, target: number): boolean {
  const g = w.graph
  for (let e = g.nStart[target]; e < g.nStart[target + 1] && g.nDist[e] <= CIV.distScale; e++) {
    const o = w.lights.owner[g.nIdx[e]]
    if (o >= 0 && o !== civ.id && relationOf(w, civ.id, o) === RELATION.border) {
      return true
    }
  }
  return false
}

/* A9 launch: a keyed source among the civ's lights, then the best target in its reach by rich^1.5 (rich^3 when seeking) x exp(-d / 16): unowned, not bound for, in the civ's galaxy, not beside a border rival. */
export function onLaunch(w: CivWorld, civ: Civ, index: number, year: number): void {
  if (!isLive(civ) || civ.stage !== STAGE.starfaring || civ.lights === 0) {
    return
  }
  const t = w.lights
  const g = w.graph
  let pickAt = Math.floor(unit(w.seed, civ.id, year, SALT.source + index) * civ.lights)
  let source = -1
  for (let s = 0; s < t.count && source < 0; s++) {
    if (t.civ[s] === civ.id && pickAt-- === 0) {
      source = t.light[s]
    }
  }
  if (source < 0) {
    return
  }
  const rich = civ.seekRich === 1 ? g.rich3 : g.richW
  const cands: number[] = []
  const weights: number[] = []
  for (let e = g.nStart[source]; e < g.nStart[source + 1]; e++) {
    const j = g.nIdx[e]
    if (t.owner[j] < 0 && w.inbound[j] < 0 && g.galaxy[j] === civ.galaxy && !blocked(w, civ, j)) {
      cands.push(e)
      weights.push(rich[j] * Math.exp(-g.nDist[e] / CIV.distScale))
    }
  }
  const pick = pickIndex(weights, unit(w.seed, civ.id, year, SALT.target + index))
  if (pick < 0) {
    return
  }
  const target = g.nIdx[cands[pick]]
  w.inbound[target] = civ.id
  const flight = Math.round(g.nDist[cands[pick]] * YEARS_PER_UNIT)
  pushKey(w, year + flight + CIV.settleDelay, KEY.settle, civ.id, source, target, 0, year)
  logLaunch(w, civ.id, source, target, year, year + flight, LAUNCH_KIND.colony)
}

/* Arrival plus the settle delay: an open, unowned target settles and meets any foreign light in its reach; a foreign-owned target means contact, not a fight; one that closed in flight is lost to the ship. */
export function onSettle(w: CivWorld, civ: Civ, target: number, year: number): void {
  if (w.inbound[target] === civ.id) {
    w.inbound[target] = -1
  }
  if (!isLive(civ) || civ.stage !== STAGE.starfaring) {
    return
  }
  const t = w.lights
  const owner = t.owner[target]
  if (owner >= 0) {
    if (owner !== civ.id) {
      contact(w, civ, w.civs[owner], year)
    }
    return
  }
  if (!claimLight(w, civ, target, year)) {
    return
  }
  emit(w, 'settle', civ.id, year, target)
  const g = w.graph
  for (let e = g.nStart[target]; e < g.nStart[target + 1]; e++) {
    const o = t.owner[g.nIdx[e]]
    if (o >= 0 && o !== civ.id) {
      contact(w, civ, w.civs[o], year)
    }
  }
}

/* R below 0: the farthest light from the capital goes, never the capital itself. */
export function onAbandon(w: CivWorld, civ: Civ, year: number): void {
  if (!isLive(civ) || civ.lights <= 1 || civ.capital < 0) {
    return
  }
  const t = w.lights
  let far = -1
  let farD = -1
  for (let s = 0; s < t.count; s++) {
    const light = t.light[s]
    if (t.civ[s] !== civ.id || light === civ.capital) {
      continue
    }
    const d = lightDist(w.graph, civ.capital, light)
    if (d > farD || (d === farD && light < far)) {
      far = light
      farD = d
    }
  }
  if (far >= 0) {
    loseLight(w, far, year)
    emit(w, 'abandon', civ.id, year, far)
  }
}
