import { describe, expect, test } from 'bun:test'
import { FrameIntake } from '../src/app/frameIntake'
import { jetAxis, jetState, JET_STATE_ID } from '../src/features/blackHoleJets'
import { noteMeal } from '../src/features/stellarSpin'
import { Kind } from '../src/sim/bodies'
import { hash32 } from '../src/sim/rng'
import { BLACK_HOLE } from '../src/config'
import { eddingtonRatio, rotationNow } from '../src/systems/spin'
import { allocateFrame } from '../src/worker/frameData'
import { fillSpinColumns } from '../src/worker/frameSpin'
import { createGameRegion } from '../src/worker/gameRegion'
import { frameTransferables, type FrameData } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'

const SEED = 2

function intakeOf(frame: FrameData): FrameIntake {
  return new FrameIntake({ latest: frame, onFrame: null } as unknown as ConstructorParameters<typeof FrameIntake>[0])
}

describe('the frame carries rotation and hole feeding (LB-77)', () => {
  test('the columns match the bodies, are transferred, and survive a recycle', () => {
    const host = new SimHost({ seed: SEED, threads: 0, budgetMs: Infinity })
    host.handle({ type: 'command', command: { type: 'bang' } })
    while (host.region.steps < 1800) {
      host.region.step()
    }
    let { frame } = host.tick(4000)
    for (let k = 0; k < 4; k++) {
      host.handle({ type: 'recycle', frame })
      frame = host.tick(4000).frame
    }
    const { bodies } = host.region
    const n = frame.count
    expect(n).toBe(bodies.count)
    let stars = 0
    for (let i = 0; i < n; i++) {
      expect(frame.rot[i]).toBe(Math.fround(bodies.rot[i]))
      expect(frame.rotAge[i]).toBe(Math.fround(bodies.rotAge[i]))
      if (frame.kind[i] !== Kind.BlackHole) {
        expect(frame.feed[i]).toBe(0)
        expect(frame.holeJet[i]).toBe(0)
      }
      if (frame.kind[i] === Kind.Star) {
        stars++
        expect(frame.rot[i]).not.toBe(0)
      }
    }
    expect(stars).toBeGreaterThan(0)
    const buffers: ArrayBufferLike[] = frameTransferables(frame)
    for (const column of [frame.rot, frame.rotAge, frame.feed, frame.holeJet]) {
      expect(column.length).toBeGreaterThanOrEqual(n)
      expect(buffers.includes(column.buffer)).toBe(true)
    }
  }, 120_000)

  test("a hole's feed is its signed Eddington ratio and its jet flag follows the jet mass owed; filling creates no state", () => {
    const region = createGameRegion(SEED, { threads: 0 })
    const holeId = region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 150 })
    const gasId = region.addBody({ kind: Kind.Dust, x: 1, y: 0, vx: 0, vy: -1, mass: 2.5 })
    noteMeal(region, region.bodies.indexOf(holeId), region.bodies.indexOf(gasId))
    const keys = Object.keys(region.featureState).sort()
    const frame = allocateFrame(8)
    fillSpinColumns(region, frame)
    const hole = region.bodies.indexOf(holeId)
    expect(frame.feed[hole]).toBeCloseTo(-eddingtonRatio(1.25, 150), 6)
    expect(frame.holeJet[hole]).toBe(0)
    expect(Object.keys(region.featureState).sort()).toEqual(keys)
    jetState(region).owed[holeId] = 100
    fillSpinColumns(region, frame)
    expect(frame.holeJet[hole]).toBe(1)

    const off = createGameRegion(SEED, { threads: 0, disable: ['stellarSpin'] })
    off.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 150 })
    delete off.featureState[JET_STATE_ID]
    const offKeys = Object.keys(off.featureState).sort()
    fillSpinColumns(off, frame)
    expect(frame.feed[0]).toBe(0)
    expect(frame.holeJet[0]).toBe(0)
    expect(Object.keys(off.featureState).sort()).toEqual(offKeys)
  })

  test('the page reads rotation and feeding through the intake', () => {
    const frame = allocateFrame(4)
    frame.count = 3
    frame.id.set([10, 11, 12])
    frame.kind.set([Kind.Star, Kind.NeutronStar, Kind.BlackHole])
    frame.mass.set([12, 4.2, 150])
    frame.age.set([900, 5, 700])
    frame.life.set([0.95, 0, 0])
    frame.rot.set([-2e-5, (2 * Math.PI) / 0.11, 0])
    frame.rotAge.set([0, 0, 0])
    frame.feed.set([0, 0, -0.3])
    frame.holeJet.set([0, 0, 1])
    const intake = intakeOf(frame)
    const star = intake.rotationOf(10)
    expect(star).toEqual(rotationNow(Kind.Star, frame.mass[0], frame.age[0], frame.life[0], frame.rot[0], 0))
    expect(star?.omega).toBeLessThan(0)
    expect(star?.pulsar).toBe(false)
    expect(intake.rotationOf(11)?.pulsar).toBe(true)
    expect(intake.holeFeedOf(12)).toEqual({ lambda: Math.fround(0.3), sense: -1, jet: true })
    expect(intake.holeFeedOf(10)).toBeUndefined()
    expect(intake.rotationOf(99)).toBeUndefined()
    const view = intake.render(frame, 0, 0, 0).view
    expect(view.rot).toBe(frame.rot)
    expect(view.feed).toBe(frame.feed)
  })

  test('the jet axis is the one the sim fires along', () => {
    const expected = 2 * Math.PI * (hash32(SEED, 77) / 4294967296) + BLACK_HOLE.jetPrecess * 12.5
    expect(jetAxis(SEED, 77, 12.5)).toBe(expected)
  })
})
