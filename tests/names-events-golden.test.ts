import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimClient } from '../src/worker/client'
import type { FeedRecord } from '../src/worker/feed'
import type { FrameData, FromWorker } from '../src/worker/protocol'
import { SimHost, type TickResult } from '../src/worker/simHost'
import { addSlowStarPair } from './slow-star-pair'

const STEPS = 6000
const FRAME_MS = 1000 / 60

interface Run {
  hash: string
  seen: Record<string, number>
}

function runSeed2(subscribe: boolean): Run {
  const host = new SimHost({ seed: 2, threads: 0 })
  host.handle({ type: 'command', command: { type: 'bang' } })
  host.region.step()
  addSlowStarPair(host.region)
  const seen: Record<string, number> = {}
  if (subscribe) {
    for (const type of ['compactAbsorbed', 'starCollision', 'pairBroken', 'lifeRose', 'lifeFell'] as const) {
      host.region.events.on(type, () => {
        seen[type] = (seen[type] ?? 0) + 1
      })
    }
  }
  while (host.region.steps < STEPS) {
    host.region.step()
  }
  return { hash: bodyStateHash(host.region.bodies), seen }
}

function compactScene(subscribe: boolean): { hash: string; absorbed: SimEvent[] } {
  const region = new Region(9, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
  region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
  region.addBody({ kind: Kind.WhiteDwarf, x: 0.1, y: 0, mass: 1 })
  region.addBody({ kind: Kind.NeutronStar, x: 0, y: 0.3, mass: 1.4 })
  const absorbed: SimEvent[] = []
  if (subscribe) {
    region.events.on('compactAbsorbed', (event) => {
      absorbed.push(event)
    })
  }
  for (let s = 0; s < 20; s++) {
    region.step()
  }
  return { hash: bodyStateHash(region.bodies), absorbed }
}

describe('names events leave the universe unchanged', () => {
  test('a subscriber on compactAbsorbed, starCollision, pairBroken, lifeRose and lifeFell leaves the 6,000-step body hash unchanged', () => {
    const quiet = runSeed2(false)
    const watched = runSeed2(true)
    expect(watched.hash).toBe(quiet.hash)
    expect(watched.seen.starCollision).toBeGreaterThan(0)
  }, 120_000)

  test('a subscriber on compactAbsorbed leaves a compact absorption scene unchanged, and sees the absorptions', () => {
    const quiet = compactScene(false)
    const watched = compactScene(true)
    expect(watched.hash).toBe(quiet.hash)
    expect(watched.absorbed.length).toBeGreaterThan(0)
  })

  test('onFeed delivers each record once, in order, after latest is set and before onFrame', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 0
    const results: TickResult[] = []
    for (let k = 0; k < 3; k++) {
      const id = host.region.addBody({ kind: Kind.Dust, x: 50 * k, y: 0, mass: 12 })
      ignite(host.region, host.region.bodies.indexOf(id), 'pairs')
      results.push(host.tick(FRAME_MS))
    }

    const link: { deliver: ((message: FromWorker) => void) | null } = { deliver: null }
    const client = new SimClient(1, (onMessage) => {
      link.deliver = onMessage
      return { send() {}, dispose() {} }
    })
    const trace: string[] = []
    const tapped: { records: readonly FeedRecord[]; latest: FrameData | null }[] = []
    client.onFeed = (records) => {
      trace.push('feed')
      tapped.push({ records, latest: client.latest })
    }
    client.onFrame = () => {
      trace.push('frame')
    }

    for (const { frame, events, stats } of results) {
      link.deliver?.({ type: 'frame', frame, events, stats })
    }

    expect(trace).toEqual(['feed', 'frame', 'feed', 'frame', 'feed', 'frame'])
    tapped.forEach((entry, k) => {
      expect(entry.latest).toBe(results[k].frame)
      expect(entry.records).toBe(results[k].frame.events)
    })
    const all = results.flatMap((r) => r.frame.events)
    expect(all.length).toBeGreaterThan(0)
    expect(client.peekFeed()).toEqual(all)
    expect(client.drainFeed()).toEqual(all)
    expect(client.peekFeed()).toEqual([])
  })
})
