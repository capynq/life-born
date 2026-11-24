import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import type { Galaxy } from '../src/galaxies/tracker'
import { LABEL_BOX_PX, LABEL_CLAMP_PX, LABEL_GAP_PX, LABEL_REACH_MAX, clampY, layoutGalaxyLabels, type LabelView } from '../src/galaxies/labels'

const VIEW: LabelView = {
  zoom: 1,
  viewW: 1000,
  viewH: 800,
  worldToScreenX: (wx) => wx + 500,
  worldToScreenY: (wy) => wy + 400,
}

function galaxy(uid: number, cx: number, cy: number, radius: number): Galaxy {
  return { uid, name: `G${uid}`, tag: 'LBG-0001', anchorId: uid, count: 40, members: new Set<number>(), cx, cy, radius, established: true } as unknown as Galaxy
}

describe('galaxy label placement', () => {
  test('a label sits above the galaxy top edge, off the bright core at the centre', () => {
    const g = galaxy(1, 0, 0, 40)
    const [label] = layoutGalaxyLabels([g], VIEW, [])
    const anchorY = VIEW.worldToScreenY(0) * ART_SCALE
    const radiusPx = 40 * VIEW.zoom * ART_SCALE
    expect(label.y).toBeLessThan(anchorY - radiusPx)
    expect(anchorY - label.y).toBeGreaterThanOrEqual(radiusPx + LABEL_GAP_PX * ART_SCALE - 1e-9)
    expect(label.x).toBeCloseTo(VIEW.worldToScreenX(0) * ART_SCALE, 9)
  })

  test('the label moves with the galaxy and keeps its alpha and name', () => {
    const [label] = layoutGalaxyLabels([galaxy(7, 120, -30, 25)], VIEW, [])
    expect(label.uid).toBe(7)
    expect(label.name).toBe('G7')
    expect(label.alpha).toBeGreaterThan(0)
    expect(label.x).toBeCloseTo(VIEW.worldToScreenX(120) * ART_SCALE, 9)
  })

  test('a galaxy larger than the viewport still gets its label clamped on screen', () => {
    const [label] = layoutGalaxyLabels([galaxy(2, 0, 0, 2000)], VIEW, [])
    const pad = LABEL_CLAMP_PX * ART_SCALE
    expect(label.y).toBeGreaterThanOrEqual(pad)
    expect(label.y).toBeLessThanOrEqual(VIEW.viewH * ART_SCALE - pad)
  })

  test('a wide galaxy keeps its label near the core, just above a bracket of at most 30% of the short side', () => {
    const [label] = layoutGalaxyLabels([galaxy(3, 0, 0, 1000)], { ...VIEW, worldToScreenY: (wy) => wy + 300 }, [])
    const anchorY = 300 * ART_SCALE
    const reach = LABEL_REACH_MAX * Math.min(VIEW.viewW, VIEW.viewH) * ART_SCALE + LABEL_GAP_PX * ART_SCALE
    expect(anchorY - label.y).toBeCloseTo(Math.min(reach, anchorY - LABEL_CLAMP_PX * ART_SCALE), 6)
    expect(anchorY - label.y).toBeLessThanOrEqual(reach + 1e-9)
  })

  test('clampY keeps any height inside the view with the same pad', () => {
    const pad = LABEL_CLAMP_PX * ART_SCALE
    expect(clampY(-500, VIEW)).toBe(pad)
    expect(clampY(1e6, VIEW)).toBe(VIEW.viewH * ART_SCALE - pad)
    expect(clampY(900, VIEW)).toBe(900)
  })
})

function sized(g: Galaxy, count: number): Galaxy {
  return { ...g, count }
}

function boxesOverlap(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  return Math.abs(a.x - b.x) < LABEL_BOX_PX.w && Math.abs(a.y - b.y) < LABEL_BOX_PX.h
}

describe('label collisions', () => {
  test('overlapping labels are moved apart or the smaller is hidden', () => {
    const crowd = [101, 102, 103, 104, 105, 106].map((uid) => sized(galaxy(uid, 0, 0, 0), 70 - uid))
    const labels = layoutGalaxyLabels(crowd, VIEW, [], undefined, null, [], true)
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        expect(boxesOverlap(labels[i], labels[j])).toBe(false)
      }
    }
    expect(labels.map((l) => l.uid)).toEqual([101, 102, 103, 104])

    const pair = [sized(galaxy(111, 0, 0, 0), 90), sized(galaxy(112, 0, 0, 0), 30)]
    const moved = layoutGalaxyLabels(pair, VIEW, [], undefined, null, [], true)
    expect(moved.map((l) => l.uid)).toEqual([111, 112])
    expect(boxesOverlap(moved[0], moved[1])).toBe(false)
  })

  test('label placement is stable frame to frame', () => {
    const crowd = [121, 122, 123, 124, 125].map((uid) => sized(galaxy(uid, 0, 0, 0), 60 - uid))
    const first = layoutGalaxyLabels(crowd, VIEW, [], undefined, null, [], true)
    const offsets = first.map((l) => ({ uid: l.uid, dx: l.x - VIEW.worldToScreenX(0) * ART_SCALE, dy: l.y - VIEW.worldToScreenY(0) * ART_SCALE }))
    for (let frame = 1; frame < 30; frame++) {
      const drift = crowd.map((g, k) => ({ ...g, cx: 0.3 * Math.sin(frame + k), cy: 0.3 * Math.cos(frame * 1.7 + k) }))
      const now = layoutGalaxyLabels(drift, VIEW, [], undefined, null, [], true)
      expect(now.map((l) => l.uid)).toEqual(first.map((l) => l.uid))
      now.forEach((l, k) => {
        const shift = VIEW.worldToScreenX(drift[k].cx) * ART_SCALE - VIEW.worldToScreenX(0) * ART_SCALE
        const shiftY = VIEW.worldToScreenY(drift[k].cy) * ART_SCALE - VIEW.worldToScreenY(0) * ART_SCALE
        expect(l.x - shift - (VIEW.worldToScreenX(0) * ART_SCALE + offsets[k].dx)).toBeCloseTo(0, 9)
        expect(l.y - shiftY - (VIEW.worldToScreenY(0) * ART_SCALE + offsets[k].dy)).toBeCloseTo(0, 9)
      })
    }
  })

  test('a label keeps its spot while it is still free, rather than jumping to the first free spot', () => {
    const big = sized(galaxy(131, 0, 0, 0), 100)
    const mid = sized(galaxy(132, 0, 0, 0), 90)
    const small = sized(galaxy(133, 0, 0, 0), 10)
    const first = layoutGalaxyLabels([big, mid, small], VIEW, [], undefined, null, [], true)
    const smallFirst = first.find((l) => l.uid === 133)
    expect(smallFirst).toBeDefined()
    const second = layoutGalaxyLabels([big, small], VIEW, [], undefined, null, [], true)
    const smallSecond = second.find((l) => l.uid === 133)
    expect(smallSecond?.x).toBeCloseTo(smallFirst?.x ?? NaN, 9)
    expect(smallSecond?.y).toBeCloseTo(smallFirst?.y ?? NaN, 9)
  })

  test('labels near the view edge stay inside the view', () => {
    const edge = galaxy(141, 490, 0, 20)
    const [label] = layoutGalaxyLabels([edge], VIEW, [], undefined, null, [], true)
    const pad = LABEL_CLAMP_PX * ART_SCALE
    expect(label.x).toBeLessThanOrEqual(VIEW.viewW * ART_SCALE - pad)
    expect(label.x).toBeGreaterThanOrEqual(pad)
  })
})
