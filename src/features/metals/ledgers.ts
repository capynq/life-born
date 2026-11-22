import type { Region } from '../../engine/region'
import { addMetal, noteEscape, noteLost, setMetal, takeMetal, zOf } from './flows'
import { metalLedger, metalsOn, ratio } from './state'

/* The cosmic feed: pool, then owed (each halo's hot gas), then due (cooled), then new grains. Each ledger carries metal mass beside the feed's own masses. */
export function feedRetire(region: Region, uid: number, heir: number | undefined): void {
  if (!metalsOn(region)) {
    return
  }
  const ledger = metalLedger(region)
  const owed = ledger.owed[uid] ?? 0
  const due = ledger.due[uid] ?? 0
  if (heir !== undefined) {
    ledger.owed[heir] = (ledger.owed[heir] ?? 0) + owed
    ledger.due[heir] = (ledger.due[heir] ?? 0) + due
  } else {
    ledger.pool += owed + due
  }
  delete ledger.owed[uid]
  delete ledger.due[uid]
}

export function feedGive(region: Region, asks: [number, number][], share: number, poolBefore: number): void {
  if (!metalsOn(region)) {
    return
  }
  const ledger = metalLedger(region)
  const z = ratio(ledger.pool, poolBefore)
  for (const [uid, ask] of asks) {
    const metal = z * ask * share
    ledger.owed[uid] = (ledger.owed[uid] ?? 0) + metal
    ledger.pool -= metal
  }
}

export function feedCool(region: Region, uid: number, cooled: number, owedBefore: number): void {
  if (!metalsOn(region) || !(cooled > 0)) {
    return
  }
  const ledger = metalLedger(region)
  const metal = ratio(ledger.owed[uid], owedBefore) * cooled
  ledger.due[uid] = (ledger.due[uid] ?? 0) + metal
  ledger.owed[uid] = (ledger.owed[uid] ?? 0) - metal
}

export function feedSpawn(region: Region, uid: number, dueBefore: number, index: number): void {
  if (!metalsOn(region)) {
    return
  }
  const ledger = metalLedger(region)
  const z = ratio(ledger.due[uid], dueBefore)
  const mass = region.bodies.mass[index]
  setMetal(region, index, mass, z)
  ledger.due[uid] = (ledger.due[uid] ?? 0) - mass * z
}

/* The quasar hot halo, per hole id. */
export function hotHold(region: Region, hole: number, id: number, mass: number, toVoid: boolean): void {
  if (!metalsOn(region)) {
    return
  }
  const z = zOf(region, hole)
  takeMetal(region, hole, mass, z)
  if (toVoid) {
    noteEscape(region, mass, z)
  } else {
    const hot = metalLedger(region).hot
    hot[id] = (hot[id] ?? 0) + mass * z
  }
}

export function holeZ(region: Region, hole: number): number | null {
  return metalsOn(region) ? zOf(region, hole) : null
}

export function hotTake(region: Region, hole: number, mass: number, z: number | null): void {
  if (z !== null) {
    takeMetal(region, hole, mass, z)
  }
}

export function hotMove(region: Region, keepId: number, lostId: number): void {
  if (!metalsOn(region)) {
    return
  }
  const hot = metalLedger(region).hot
  if (hot[lostId] !== undefined) {
    hot[keepId] = (hot[keepId] ?? 0) + hot[lostId]
    delete hot[lostId]
  }
}

export function hotDrop(region: Region, id: number): void {
  if (!metalsOn(region)) {
    return
  }
  const hot = metalLedger(region).hot
  if (hot[id] !== undefined) {
    noteLost(region, 1, hot[id])
    delete hot[id]
  }
}

export function hotRain(region: Region, id: number, heldBefore: number, from: number): void {
  if (!metalsOn(region)) {
    return
  }
  const hot = metalLedger(region).hot
  const z = ratio(hot[id], heldBefore)
  const { bodies } = region
  for (let i = from; i < bodies.count; i++) {
    setMetal(region, i, bodies.mass[i], z)
    hot[id] = (hot[id] ?? 0) - bodies.mass[i] * z
  }
}

export function grainsFrom(region: Region, from: number, z: number | null): void {
  if (z === null) {
    return
  }
  const { bodies } = region
  for (let i = from; i < bodies.count; i++) {
    setMetal(region, i, bodies.mass[i], z)
  }
}

export function carry(region: Region, index: number, mass: number, z: number | null | undefined): void {
  if (z !== null && z !== undefined && metalsOn(region)) {
    addMetal(region, index, mass, z)
  }
}

export function ledgerTotal(region: Region): number {
  const ledger = metalLedger(region)
  let total = ledger.pool + ledger.escaped + ledger.lost
  for (const map of [ledger.owed, ledger.due, ledger.hot]) {
    for (const v of Object.values(map)) {
      total += v
    }
  }
  return total
}

export function bodyTotal(region: Region): number {
  const { bodies } = region
  let total = 0
  for (let i = 0; i < bodies.count; i++) {
    total += bodies.metal[i]
  }
  return total
}
