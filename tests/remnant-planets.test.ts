import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import type { Region } from '../src/engine/region'
import { NO_ROGUE, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { planetsOf } from '../src/features/planetSystems/record'
import { Flag, Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems/seed'
import { SimHost } from '../src/worker/simHost'

function boxAfterBang(seed = 3): Region {
  const host = new SimHost({ seed, threads: 0, galaxy: 'a' })
  host.handle({ type: 'command', command: { type: 'bang' } })
  return host.region
}

function clearStellarBodies(region: Region): void {
  const { bodies } = region
  for (let i = bodies.count - 1; i >= 0; i--) {
    if (bodies.kind[i] !== Kind.Halo) {
      region.removeBody(i)
    }
  }
}

function sysIdWithPlanets(region: Region): number {
  for (let s = 1; s < 100_000; s++) {
    if (systemOfStar(region.seed, s).planets.length >= 2) {
      return s
    }
  }
  throw new Error('no star with a planetary system')
}

function attachRecord(region: Region, id: number, sysId: number): SystemRecord {
  const record: SystemRecord = { sysId, mask: 0, cut: 0, rogueIdx: NO_ROGUE }
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, record)
  return record
}

function recordAt(region: Region, id: number): SystemRecord | undefined {
  return region.component<SystemRecord>(SYSTEM_COMPONENT).get(id)
}

function centre(region: Region): { x: number; y: number } {
  const box = region.period()!
  return { x: box.lowX + box.size / 2, y: box.lowY + box.size / 2 }
}

describe('galaxy A: planets of a remnant that explodes or collapses are never lost silently', () => {
  test('a white dwarf over its limit that explodes releases each planet as a rogue or a logged loss', () => {
    const region = boxAfterBang()
    clearStellarBodies(region)
    const { bodies } = region
    const sysId = sysIdWithPlanets(region)
    const { x, y } = centre(region)
    const wd = region.addBody({ kind: Kind.WhiteDwarf, x, y, mass: 4.5 })
    const record = attachRecord(region, wd, sysId)
    const planets = planetsOf(region, record)
    const stripped: Extract<SimEvent, { type: 'planetStripped' }>[] = []
    let exploded = false
    region.events.on('planetStripped', (event) => {
      if (event.sysId === sysId) {
        stripped.push(event)
      }
    })
    region.events.on('typeIa', () => {
      exploded = true
    })
    for (let s = 0; s < 16 && !exploded; s++) {
      region.step()
    }
    expect(exploded).toBe(true)
    expect(bodies.indexOf(wd)).toBe(-1)
    expect(recordAt(region, wd)).toBeUndefined()
    expect(stripped.map((e) => e.index).sort((a, b) => a - b)).toEqual(planets.map((p) => p.index))
    expect(stripped.every((e) => e.cause === 'supernova')).toBe(true)
    const rogues = stripped.filter((e) => e.rogueId !== null)
    expect(rogues.length).toBeGreaterThan(0)
    for (const event of rogues) {
      const at = bodies.indexOf(event.rogueId!)
      expect(at).toBeGreaterThanOrEqual(0)
      expect(bodies.kind[at]).toBe(Kind.Planet)
      expect(bodies.flags[at] & Flag.Rogue).toBeTruthy()
      expect(recordAt(region, event.rogueId!)).toMatchObject({ sysId, rogueIdx: event.index })
    }
  }, 30_000)

  test('a neutron star over its limit that collapses carries no system record, so it has no planets to lose', () => {
    const region = boxAfterBang()
    clearStellarBodies(region)
    const { bodies } = region
    const { x, y } = centre(region)
    const ns = region.addBody({ kind: Kind.NeutronStar, x, y, mass: 8 })
    const strippedHere: SimEvent[] = []
    region.events.on('planetStripped', (event) => {
      strippedHere.push(event)
    })
    let collapsed: Extract<SimEvent, { type: 'remnantCollapsed' }> | undefined
    region.events.on('remnantCollapsed', (event) => {
      collapsed = event
    })
    for (let s = 0; s < 16 && collapsed === undefined; s++) {
      region.step()
    }
    expect(collapsed).toBeDefined()
    expect(collapsed!.id).toBe(ns)
    expect(bodies.kind[bodies.indexOf(collapsed!.newId)]).toBe(Kind.BlackHole)
    expect(recordAt(region, collapsed!.newId)).toBeUndefined()
    expect(strippedHere).toEqual([])
  }, 30_000)
})
