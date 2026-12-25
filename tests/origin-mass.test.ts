import { describe, expect, test } from 'bun:test'
import { FrameIntake } from '../src/app/frameIntake'
import { GAME_SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { METALS } from '../src/features/metals'
import { NO_ROGUE, planetSystemsFeature, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { originMass, originRow } from '../src/render/birthDisc/loneOrigin'
import type { OwnView } from '../src/app/pairBook'
import { Kind } from '../src/sim/bodies'
import { FORMATION_MAX } from '../src/systems/formation'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import type { SimClient } from '../src/worker/client'

/* From the sim through its frame and the page's view of it to the reader: how heavy the star of a lost world was. */

const NEAR = 0.01

function addStar(region: Region, x: number, mass: number): number {
  const id = region.addBody({ kind: Kind.Dust, x, y: 0, mass })
  const { bodies } = region
  bodies.metal[bodies.indexOf(id)] = mass * METALS.solar
  ignite(region, bodies.indexOf(id), 'pairs')
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE, bornAt: region.time - FORMATION_MAX })
  return id
}

function pageView(region: Region): OwnView {
  const frame = allocateFrame(64)
  fillFrame(region, frame)
  const client: Pick<SimClient, 'latest' | 'onFrame'> = { latest: frame, onFrame: null as never }
  return new FrameIntake(client).render(frame, 0, 0, 0).view
}

/* Worlds let go on the way to the event `ends`, over so many seeds that some live on, each with what the reader says its star weighed. */
function readings(ends: 'starDied' | 'starCollision', set: (region: Region) => number, enough = 3): { star: number; host: number; mass: number; row: number }[] {
  const found: { star: number; host: number; mass: number; row: number }[] = []
  for (let seed = 1; seed < 400 && found.length < enough; seed++) {
    const region = new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature)
    const star = set(region)
    region.events.drain()
    for (let k = 0, over = false; k < 4000 && !over; k++) {
      region.step()
      over = region.events.drain().some((event) => event.type === ends)
    }
    const view = pageView(region)
    for (let row = 0; row < view.count; row++) {
      if (view.kind[row] === Kind.Planet && view.sysId?.[row] === star) {
        const host = originRow(view, star)
        found.push({ star, host, mass: originMass(view, row, host), row })
      }
    }
  }
  return found
}

describe('what a lost world says of the star it came from', () => {
  test.each([40, 70])('of one that blew up, its mass before that, not that of the core it left (%d)', (mass) => {
    const all = readings('starDied', (region) => {
      const star = addStar(region, 0, mass)
      setFuel(region, star, 1)
      return star
    })
    expect(all.length).toBeGreaterThanOrEqual(3)
    for (const one of all) {
      expect(one.host).toBe(-1)
      expect(one.mass).toBeCloseTo(mass, 3)
    }
  })

  test('of the lighter of two that met, its own mass, not that of what the two became', () => {
    const all = readings('starCollision', (region) => {
      addStar(region, 0, 20)
      return addStar(region, NEAR, 9)
    })
    expect(all.length).toBeGreaterThanOrEqual(3)
    for (const one of all) {
      expect(one.mass).toBeCloseTo(9, 3)
    }
  })

  test('a star says nothing of the kind of itself', () => {
    const region = new Region(1, GAME_SIM).install(planetSystemsFeature)
    addStar(region, 0, 12)
    const view = pageView(region) as OwnView & { originMass?: ArrayLike<number> }
    expect(Array.from(view.originMass ?? [NaN]).slice(0, view.count)).toEqual([0])
    expect(originMass(view, 0, 0)).toBeCloseTo(12, 5)
  })
})
