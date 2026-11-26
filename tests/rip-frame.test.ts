import { describe, expect, test } from 'bun:test'
import { FinaleGuide } from '../src/app/finaleGuide'
import { RIP_RIDE_S, finaleEnd, finaleStart } from '../src/app/finaleTiming'
import { RIP_BLEND_S, RIP_FRAME_SHARE, RipFrame, type RipView } from '../src/app/ripFrame'
import type { ViewPose } from '../src/render/camera'

const VIEW_W = 427
const VIEW_H = 267
const MEMBERS = 300
const OTHERS = 200

interface Sky {
  count: number
  id: Uint32Array
  x: Float64Array
  y: Float64Array
  home: { x: number; y: number }[]
}

/* A torn galaxy: members scattered round a centre that drifts, spreading by `spread`, among bodies that are not members. */
function sky(centre: { x: number; y: number }): Sky {
  const count = MEMBERS + OTHERS
  const home: { x: number; y: number }[] = []
  let seed = 7
  const next = (): number => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (let i = 0; i < count; i++) {
    const a = next() * Math.PI * 2
    const r = i < MEMBERS ? 40 * Math.sqrt(next()) : 400 + 600 * next()
    home.push({ x: Math.cos(a) * r, y: Math.sin(a) * r })
  }
  const s: Sky = { count, id: new Uint32Array(count), x: new Float64Array(count), y: new Float64Array(count), home }
  for (let i = 0; i < count; i++) {
    s.id[i] = 1000 + i
  }
  place(s, centre, 1, 0)
  return s
}

function place(s: Sky, centre: { x: number; y: number }, spread: number, period: number): void {
  for (let i = 0; i < s.count; i++) {
    const x = centre.x + s.home[i].x * spread
    const y = centre.y + s.home[i].y * spread
    s.x[i] = period > 0 ? x - period * Math.floor(x / period) : x
    s.y[i] = period > 0 ? y - period * Math.floor(y / period) : y
  }
}

function viewOf(s: Sky, period: () => number): RipView {
  return { drawn: () => s, period, viewMin: () => Math.min(VIEW_W, VIEW_H) }
}

function shareInFrame(s: Sky, pose: ViewPose, period: number): number {
  let inside = 0
  for (let i = 0; i < MEMBERS; i++) {
    let dx = s.x[i] - pose.x
    let dy = s.y[i] - pose.y
    if (period > 0) {
      dx -= period * Math.round(dx / period)
      dy -= period * Math.round(dy / period)
    }
    if (Math.abs(dx * pose.zoom) <= VIEW_W / 2 && Math.abs(dy * pose.zoom) <= VIEW_H / 2) {
      inside++
    }
  }
  return inside / MEMBERS
}

const memberIds = (s: Sky): number[] => Array.from(s.id.slice(0, MEMBERS))

describe('the rip frames the torn galaxy (LB-17)', () => {
  test('it takes over the pose it is handed without a jump, then follows the centroid and backs off as the members spread', () => {
    const centre = { x: 5000, y: -3000 }
    const s = sky(centre)
    const frame = new RipFrame(memberIds(s), viewOf(s, () => 0))
    const handed: ViewPose = { x: centre.x + 12, y: centre.y - 8, zoom: 3 }
    const first = frame.pose(0, handed)
    expect(first).not.toBeNull()
    expect(first?.x).toBeCloseTo(handed.x, 9)
    expect(first?.y).toBeCloseTo(handed.y, 9)
    expect(first?.zoom).toBeCloseTo(handed.zoom, 9)
    let pose = first as ViewPose
    let lastZoom = pose.zoom
    for (let k = 1; k <= 300; k++) {
      const t = k / 30
      centre.x += 3
      centre.y -= 1
      place(s, centre, 1 + t * t, 0)
      pose = frame.pose(t, pose) ?? pose
      expect(pose.zoom).toBeLessThanOrEqual(lastZoom * (1 + 1e-12))
      lastZoom = pose.zoom
      if (t > RIP_BLEND_S) {
        expect(shareInFrame(s, pose, 0)).toBeGreaterThanOrEqual(RIP_FRAME_SHARE)
      }
    }
    let mx = 0
    let my = 0
    for (let i = 0; i < MEMBERS; i++) {
      mx += s.x[i]
      my += s.y[i]
    }
    expect(pose.x).toBeCloseTo(mx / MEMBERS, 6)
    expect(pose.y).toBeCloseTo(my / MEMBERS, 6)
    expect(pose.zoom).toBeLessThan(handed.zoom / 20)
  })

  test('a galaxy across the box edge is framed on its nearest images, not split', () => {
    const period = 2000
    const centre = { x: 1995, y: 4 }
    const s = sky(centre)
    place(s, centre, 1, period)
    const frame = new RipFrame(memberIds(s), viewOf(s, () => period))
    let pose: ViewPose = { x: 1995, y: 4, zoom: 2 }
    for (let k = 0; k <= 60; k++) {
      pose = frame.pose(k / 30, pose) ?? pose
    }
    expect(Math.abs(pose.x - 1995)).toBeLessThan(5)
    expect(Math.abs(pose.y - 4)).toBeLessThan(5)
    expect(shareInFrame(s, pose, period)).toBeGreaterThanOrEqual(RIP_FRAME_SHARE)
  })

  test('a camera the box wrap moved by a period is framed on the image it now looks at', () => {
    const period = 2000
    const centre = { x: 1990, y: 500 }
    const s = sky(centre)
    place(s, centre, 1, period)
    const frame = new RipFrame(memberIds(s), viewOf(s, () => period))
    let pose: ViewPose = { x: 1990, y: 500, zoom: 2 }
    for (let k = 0; k <= 45; k++) {
      pose = frame.pose(k / 30, pose) ?? pose
    }
    const wrapped = frame.pose(46 / 30, { ...pose, x: pose.x - period })
    expect(Math.abs((wrapped?.x ?? 0) - (pose.x - period))).toBeLessThan(1)
    expect(Math.abs((wrapped?.y ?? 0) - pose.y)).toBeLessThan(1)
  })

  test('with its members gone it leaves the framing as it is', () => {
    const s = sky({ x: 0, y: 0 })
    const frame = new RipFrame([1, 2, 3], viewOf(s, () => 0))
    expect(frame.pose(0, { x: 0, y: 0, zoom: 1 })).toBeNull()
  })

  test('the rip guide hands over to the frame after the ride, and keeps the comoving hold with no galaxy', () => {
    const tear = finaleStart('rip') ?? 0
    const s = sky({ x: 100, y: 100 })
    const guide = new FinaleGuide('rip', new RipFrame(memberIds(s), viewOf(s, () => 0)))
    const start = { x: 100, y: 100, zoom: 2 }
    expect(guide.pose(tear + 1, start)).toBeNull()
    expect(guide.pose(tear + RIP_RIDE_S + 1, start)).toEqual(start)
    expect(new FinaleGuide('rip').pose(tear + RIP_RIDE_S + 1, start)).toEqual(start)
  })

  test('from the end on the guide frames where the members are drawn, whatever the camera does (LB-46)', () => {
    const tear = finaleStart('rip') ?? 0
    const end = finaleEnd('rip') ?? 0
    const centre = { x: 100, y: 100 }
    const s = sky(centre)
    const guide = new FinaleGuide('rip', new RipFrame(memberIds(s), viewOf(s, () => 0)))
    let pose: ViewPose = { x: 100, y: 100, zoom: 2 }
    for (let t = tear + RIP_RIDE_S; t < end; t += 1 / 30) {
      place(s, centre, 1 + (t - tear) / 4, 0)
      pose = guide.pose(t, pose) ?? pose
    }
    const at = guide.pose(end, pose)
    expect(at).not.toBeNull()
    for (const later of [end + 0.1, end + 60]) {
      expect(guide.pose(later, { x: -9, y: 9, zoom: 0.001 })).toEqual(at)
    }
    for (let i = 0; i < s.count; i++) {
      s.x[i] += 400
    }
    const caught = guide.pose(end + 61, { x: 7, y: 7, zoom: 5 })
    expect((caught?.x ?? 0) - (at?.x ?? 0)).toBeCloseTo(400, 6)
    expect(caught?.zoom).toBe(at?.zoom)
  })
})
