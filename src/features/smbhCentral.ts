import { GALAXY_A } from '../config'
import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'
import { wrapDelta } from '../sim/period'
import { grossOf } from './blackHoleJets'
import { haloRecords } from './halos/model'

export const SMBH_STICKY_ID = 'smbhSticky'

interface SmbhSticky {
  home: Record<number, number>
  incumbent: Record<number, number>
  rival: Record<number, [number, number]>
}

interface Deep {
  rec: number
  d: number
}

function stickyOf(region: Region): SmbhSticky {
  return region.state<SmbhSticky>(SMBH_STICKY_ID, () => ({ home: {}, incumbent: {}, rival: {} }))
}

export function hostMassWithin(region: Region, x: number, y: number, radius: number): number {
  const { bodies } = region
  const size = region.period()?.size ?? 0
  let total = 0
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    if (kind !== Kind.Star && kind !== Kind.WhiteDwarf && kind !== Kind.NeutronStar) {
      continue
    }
    const dx = size > 0 ? wrapDelta(bodies.x[i] - x, size) : bodies.x[i] - x
    const dy = size > 0 ? wrapDelta(bodies.y[i] - y, size) : bodies.y[i] - y
    if (Math.hypot(dx, dy) <= radius) {
      total += bodies.mass[i]
    }
  }
  return total
}

/* A hole's home is the halo it sits deepest in, kept while it stays inside that halo's r_t and no other halo's take radius. Each halo's title is the incumbent, held while the incumbent stays at home; a rival in take outweighing it by margin for passes censuses in a row takes it. */
export function stickyHaloPath(region: Region, holes: readonly number[], claimed: Set<number>, settle: (id: number, central: boolean, host: number) => void): void {
  const { bodies } = region
  const size = region.period()?.size ?? 0
  const sticky = stickyOf(region)
  const records = haloRecords(region)
  const owner = new Map<number, Deep>()
  const home = new Map<number, Deep>()
  const elsewhere = new Set<number>()
  records.forEach((record, r) => {
    const a = bodies.indexOf(record.anchorId)
    if (a < 0) {
      return
    }
    for (const i of holes) {
      const dx = size > 0 ? wrapDelta(bodies.x[i] - bodies.x[a], size) : bodies.x[i] - bodies.x[a]
      const dy = size > 0 ? wrapDelta(bodies.y[i] - bodies.y[a], size) : bodies.y[i] - bodies.y[a]
      const d = Math.hypot(dx, dy) / record.r_t
      const prev = owner.get(i)
      if (d <= 1 && (prev === undefined || d < prev.d)) {
        owner.set(i, { rec: r, d })
      }
      if (sticky.home[bodies.id[i]] === record.uid) {
        home.set(i, { rec: r, d })
      } else if (d <= GALAXY_A.take) {
        elsewhere.add(i)
      }
    }
  })
  for (const i of holes) {
    const kept = home.get(i)
    if (kept !== undefined && kept.d <= 1 && !elsewhere.has(i)) {
      owner.set(i, kept)
    }
    const o = owner.get(i)
    if (o === undefined) {
      delete sticky.home[bodies.id[i]]
    } else {
      sticky.home[bodies.id[i]] = records[o.rec].uid
    }
  }
  const live = new Set<number>()
  records.forEach((record, r) => {
    live.add(record.uid)
    const mine = holes.filter((i) => owner.get(i)?.rec === r)
    if (mine.length === 0) {
      delete sticky.incumbent[record.uid]
      delete sticky.rival[record.uid]
      record.centralHoleId = -1
      return
    }
    const a = bodies.indexOf(record.anchorId)
    const dOf = (i: number): number => owner.get(i)?.d ?? Infinity
    const gross = (i: number): number => grossOf(region, bodies.id[i])
    const better = (i: number, j: number): boolean => gross(i) > gross(j) || (gross(i) === gross(j) && bodies.id[i] < bodies.id[j])
    let champ = mine.find((i) => bodies.id[i] === sticky.incumbent[record.uid] && dOf(i) <= GALAXY_A.hold)
    if (champ !== undefined) {
      let rival = -1
      for (const i of mine) {
        if (i !== champ && dOf(i) <= GALAXY_A.take && (rival < 0 || better(i, rival))) {
          rival = i
        }
      }
      if (rival >= 0 && gross(rival) >= GALAXY_A.margin * gross(champ)) {
        const prev = sticky.rival[record.uid]
        const n = prev !== undefined && prev[0] === bodies.id[rival] ? prev[1] + 1 : 1
        if (n >= GALAXY_A.passes) {
          champ = rival
          delete sticky.rival[record.uid]
        } else {
          sticky.rival[record.uid] = [bodies.id[rival], n]
        }
      } else {
        delete sticky.rival[record.uid]
      }
    } else {
      delete sticky.rival[record.uid]
      for (const i of mine) {
        if (dOf(i) <= GALAXY_A.take && (champ === undefined || better(i, champ))) {
          champ = i
        }
      }
    }
    if (champ === undefined) {
      delete sticky.incumbent[record.uid]
      record.centralHoleId = -1
    } else {
      sticky.incumbent[record.uid] = bodies.id[champ]
      record.centralHoleId = bodies.id[champ]
    }
    const host = hostMassWithin(region, bodies.x[a], bodies.y[a], record.r_t)
    for (const i of mine) {
      claimed.add(bodies.id[i])
      settle(bodies.id[i], i === champ, host)
    }
  })
  const holeIds = new Set(holes.map((i) => bodies.id[i]))
  for (const key of Object.keys(sticky.home)) {
    if (!holeIds.has(Number(key))) {
      delete sticky.home[Number(key)]
    }
  }
  for (const key of Object.keys(sticky.incumbent)) {
    if (!live.has(Number(key))) {
      delete sticky.incumbent[Number(key)]
      delete sticky.rival[Number(key)]
    }
  }
}

export function handOverTitle(region: Region, lostId: number, keepId: number): void {
  const { incumbent } = stickyOf(region)
  for (const key of Object.keys(incumbent)) {
    if (incumbent[Number(key)] === lostId) {
      incumbent[Number(key)] = keepId
    }
  }
}
