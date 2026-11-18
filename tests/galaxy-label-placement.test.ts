import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import type { Galaxy } from '../src/galaxies/tracker'
import { LABEL_CLAMP_PX, LABEL_GAP_PX, clampY, layoutGalaxyLabels, type LabelView } from '../src/galaxies/labels'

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

  test('clampY keeps any height inside the view with the same pad', () => {
    const pad = LABEL_CLAMP_PX * ART_SCALE
    expect(clampY(-500, VIEW)).toBe(pad)
    expect(clampY(1e6, VIEW)).toBe(VIEW.viewH * ART_SCALE - pad)
    expect(clampY(900, VIEW)).toBe(900)
  })
})
