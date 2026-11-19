import { describe, expect, test } from 'bun:test'
import { freeFramePose } from '../src/render/camera'
import type { BoxRect } from '../src/render/edgeClamp'
import { FeedLog, recordDraft, TIDAL_REPEAT_S, type FeedWorld } from '../src/ui/feedPolicy'
import { Kind } from '../src/sim/bodies'
import type { FeedRecord } from '../src/worker/feed'

const VIEW_W = 1000
const VIEW_H = 600

function screenOf(worldX: number, worldY: number, pose: { x: number; y: number; zoom: number }): { sx: number; sy: number } {
  return { sx: (worldX - pose.x) * pose.zoom + VIEW_W / 2, sy: (worldY - pose.y) * pose.zoom + VIEW_H / 2 }
}

function touches(sx: number, sy: number, box: BoxRect, pad: number): boolean {
  return sx >= box.left - pad && sx <= box.right + pad && sy >= box.top - pad && sy <= box.bottom + pad
}

describe('system framing keeps the star and its reach clear of HUD panels', () => {
  const topLeft: BoxRect = { left: 0, top: 0, right: 300, bottom: 200 }

  test('with no panels the system is centred on the view', () => {
    const pose = freeFramePose(40, -25, 2, VIEW_W, VIEW_H, 100, [])
    expect(screenOf(40, -25, pose)).toEqual({ sx: VIEW_W / 2, sy: VIEW_H / 2 })
    expect(pose.zoom).toBe(2)
  })

  test('a top-left panel pushes the framed system clear of its box and the view edges', () => {
    const reach = 100
    const zoom = 2
    const pose = freeFramePose(0, 0, zoom, VIEW_W, VIEW_H, reach, [topLeft])
    const { sx, sy } = screenOf(0, 0, pose)
    expect(touches(sx, sy, topLeft, reach * zoom)).toBe(false)
    expect(sx).toBeGreaterThanOrEqual(reach * zoom - 1e-9)
    expect(sx).toBeLessThanOrEqual(VIEW_W - reach * zoom + 1e-9)
    expect(sy).toBeGreaterThanOrEqual(reach * zoom - 1e-9)
    expect(sy).toBeLessThanOrEqual(VIEW_H - reach * zoom + 1e-9)
  })

  test('a system too large to clear every panel keeps the view centre', () => {
    const pose = freeFramePose(0, 0, 1, VIEW_W, VIEW_H, 400, [topLeft])
    expect(screenOf(0, 0, pose)).toEqual({ sx: VIEW_W / 2, sy: VIEW_H / 2 })
  })
})

const NAMES: Record<number, string> = { 1: 'Alpha', 2: 'Alpha', 3: 'Beta' }

function world(names: Record<number, string> = NAMES): FeedWorld {
  return {
    now: () => 0,
    bodyAt: () => ({ x: 0, y: 0, kind: Kind.BlackHole, sysId: 0, mass: 40 }),
    hostStarOf: () => undefined,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: () => 'LB-1',
    planetName: () => 'b',
    haloName: () => undefined,
    galaxyNameOfBody: (id) => names[id],
  }
}

function tidal(subjectId: number, time: number): FeedRecord {
  return { type: 'blackHoleCapture', time, subjectId, otherId: -1, x: 0, y: 0, value: 0, extra: { tidal: true } }
}

describe('repeat tidal disruptions in one galaxy are routine', () => {
  test('the first disruption stays notable, repeats within the window are routine, and All still shows them', () => {
    const w = world()
    const log = new FeedLog()
    const first = log.push(recordDraft(tidal(1, 100), w))
    const repeat = log.push(recordDraft(tidal(2, 100 + TIDAL_REPEAT_S - 1), w))
    expect(first.tier).toBe('notable')
    expect(repeat.tier).toBe('routine')
    expect(log.visible('notable')).not.toContain(repeat)
    expect(log.visible('all')).toContain(repeat)
  })

  test('once the window has passed, the next disruption in that galaxy is notable again', () => {
    const log = new FeedLog()
    log.push(recordDraft(tidal(1, 100), world()))
    const later = log.push(recordDraft(tidal(2, 100 + TIDAL_REPEAT_S + 1), world()))
    expect(later.tier).toBe('notable')
  })

  test('a disruption in another galaxy is notable even inside another galaxy\'s window', () => {
    const log = new FeedLog()
    log.push(recordDraft(tidal(1, 100), world()))
    const other = log.push(recordDraft(tidal(3, 150), world()))
    expect(other.tier).toBe('notable')
  })

  test('a disruption with no known galaxy keeps the notable tier every time', () => {
    const log = new FeedLog()
    const w = world({})
    const a = log.push(recordDraft(tidal(1, 100), w))
    const b = log.push(recordDraft(tidal(2, 110), w))
    expect(a.tier).toBe('notable')
    expect(b.tier).toBe('notable')
  })
})
