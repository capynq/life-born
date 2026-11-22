import { COSMIC, COSMOS, GAME_SIM } from '../config'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { wrapDelta } from '../sim/period'
import { bodyRoom, headroom } from './dustCap'
import { galaxyA } from './galaxyA'
import { haloRecords } from './halos/model'
import { cosmosState, since, TWO_PI } from './cosmosBox'
import { feedCool, feedGive, feedRetire, feedSpawn } from './metals'

export const FEED_ID = 'cosmos.feed'

/* Gas owed to each halo: `owed` is accreted hot gas still cooling, `due` has cooled and waits for a whole grain. pool + owed + due + released is constant. */
export interface FeedState {
  pool: number
  released: number
  growth: number
  ring: number
  lastT: number
  last: Record<number, { M: number; merged: number }>
  owed: Record<number, number>
  due: Record<number, number>
}

export function feedState(region: Region): FeedState {
  return region.state<FeedState>(FEED_ID, () => ({ pool: 0, released: 0, growth: 0, ring: 0, lastT: 0, last: {}, owed: {}, due: {} }))
}

function mergedMass(rec: { mergedFrom: { mass: number }[] }): number {
  let total = 0
  for (const m of rec.mergedFrom) {
    total += m.mass
  }
  return total
}

/* Each census halo accretes feedGain times the dark mass it gained since the last pass, net of halo mergers, from the pool. A halo that merged hands its owed gas to the survivor; one that dissolved returns it to the pool. */
function accrete(region: Region, feed: FeedState): void {
  const records = haloRecords(region)
  const alive = new Set<number>()
  const heir = new Map<number, number>()
  for (const rec of records) {
    alive.add(rec.uid)
    for (const m of rec.mergedFrom) {
      heir.set(m.uid, rec.uid)
    }
  }
  const known = galaxyA(region) ? [...new Set([...Object.keys(feed.last), ...Object.keys(feed.owed), ...Object.keys(feed.due)])] : Object.keys(feed.last)
  for (const key of known) {
    const uid = Number(key)
    if (alive.has(uid)) {
      continue
    }
    const owed = feed.owed[uid] ?? 0
    const due = feed.due[uid] ?? 0
    const to = heir.get(uid)
    if (to !== undefined && alive.has(to)) {
      feed.owed[to] = (feed.owed[to] ?? 0) + owed
      feed.due[to] = (feed.due[to] ?? 0) + due
      feedRetire(region, uid, to)
    } else {
      feed.pool += owed + due
      feedRetire(region, uid, undefined)
    }
    delete feed.last[uid]
    delete feed.owed[uid]
    delete feed.due[uid]
  }
  const asks: [number, number][] = []
  let total = 0
  for (const rec of records) {
    const merged = mergedMass(rec)
    const prev = feed.last[rec.uid] ?? { M: 0, merged: 0 }
    const grown = Math.max(0, rec.M - prev.M - (merged - prev.merged))
    feed.last[rec.uid] = { M: rec.M, merged }
    feed.growth += grown
    if (grown > 0) {
      asks.push([rec.uid, COSMOS.feedGain * grown])
      total += COSMOS.feedGain * grown
    }
  }
  const give = Math.min(feed.pool, total)
  if (!(give > 0)) {
    return
  }
  feedGive(region, asks, give / total, feed.pool)
  feed.pool -= give
  for (const [uid, ask] of asks) {
    feed.owed[uid] = (feed.owed[uid] ?? 0) + (ask * give) / total
  }
}

/* The most mass the whole box may cool in `elapsed` seconds at scale a: coolRate a^-coolSlope per second, since hot halo gas thins as the box grows (0: no limit). */
export function coolLimit(elapsed: number, a: number): number {
  return COSMOS.coolRate > 0 ? COSMOS.coolRate * Math.pow(a, -COSMOS.coolSlope) * elapsed : Infinity
}

/* Hot gas cools at 1 - e^(-dt / coolTime), and the box as a whole cools no faster than coolLimit, shared in proportion. */
function cool(region: Region, feed: FeedState, elapsed: number, a: number): void {
  const share = COSMOS.coolTime > 0 ? 1 - Math.exp(-elapsed / COSMOS.coolTime) : 1
  let total = 0
  for (const owed of Object.values(feed.owed)) {
    total += owed * share
  }
  const limit = coolLimit(elapsed, a)
  const scale = total > limit ? limit / total : 1
  for (const key of Object.keys(feed.owed)) {
    const uid = Number(key)
    const owed = feed.owed[uid]
    const cooled = owed * share * scale
    feed.owed[uid] = owed - cooled
    feed.due[uid] = (feed.due[uid] ?? 0) + cooled
    feedCool(region, uid, cooled, owed)
  }
}

/* Cooled gas lands on free dark grains within 2 r_t of the halo (infalling matter, with its velocity), else on a ring at r_t falling in at 0.6 v_c. */
function spawn(region: Region, feed: FeedState): void {
  const { bodies } = region
  const G = region.config.G ?? GAME_SIM.G
  const size = cosmosState(region).box.size
  const gasMass = COSMIC.gasMass
  let room = Math.min(headroom(region), bodyRoom(region))
  for (const rec of haloRecords(region)) {
    if (room <= 0) {
      return
    }
    if ((feed.due[rec.uid] ?? 0) < gasMass) {
      continue
    }
    const h = bodies.indexOf(rec.anchorId)
    if (h < 0) {
      continue
    }
    const hx = bodies.x[h]
    const hy = bodies.y[h]
    const reach2 = 4 * rec.r_t * rec.r_t
    const near: number[] = []
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.DarkMatter) {
        continue
      }
      const dx = wrapDelta(bodies.x[i] - hx, size)
      const dy = wrapDelta(bodies.y[i] - hy, size)
      if (dx * dx + dy * dy < reach2) {
        near.push(i)
      }
    }
    while (feed.due[rec.uid] >= gasMass && room > 0) {
      if (near.length > 0) {
        const i = near[Math.floor(region.rng.next() * near.length)]
        region.addBody({
          kind: Kind.Dust,
          x: bodies.x[i] + COSMOS.feedJitter * region.rng.gaussian(),
          y: bodies.y[i] + COSMOS.feedJitter * region.rng.gaussian(),
          vx: bodies.vx[i],
          vy: bodies.vy[i],
          mass: gasMass,
        })
      } else {
        const angle = TWO_PI * region.rng.next()
        const c = Math.cos(angle)
        const s = Math.sin(angle)
        const fall = 0.6 * Math.sqrt((G * Math.max(rec.M, 1)) / rec.r_t)
        region.addBody({ kind: Kind.Dust, x: hx + rec.r_t * c, y: hy + rec.r_t * s, vx: bodies.vx[h] - fall * c, vy: bodies.vy[h] - fall * s, mass: gasMass })
        feed.ring++
      }
      feedSpawn(region, rec.uid, feed.due[rec.uid], bodies.count - 1)
      feed.due[rec.uid] -= gasMass
      feed.released += gasMass
      room--
    }
  }
}

export const feedSystem: System = {
  id: 'cosmos.feed',
  phase: 'post',
  order: 60,
  update(region: Region): void {
    if (!region.installed.includes('halos')) {
      return
    }
    const feed = feedState(region)
    const t = region.epochTime()
    const elapsed = since(t, feed.lastT)
    if (elapsed < COSMOS.feedSeconds) {
      return
    }
    feed.lastT = t
    accrete(region, feed)
    cool(region, feed, Number.isFinite(elapsed) ? elapsed : COSMOS.feedSeconds, region.cosmic === null ? 1 : region.cosmic.scale(t))
    spawn(region, feed)
  },
}
