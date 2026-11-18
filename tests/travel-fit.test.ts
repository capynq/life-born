import { describe, expect, test } from 'bun:test'
import { CloseGlide } from '../src/render/closeup'
import { fitTravelZoom, travelPhase, TRAVEL_EDGE_MARGIN_PX } from '../src/render/travelFit'
import { edgeTargetOf } from '../src/render/pairs'
import { ACTION_LABELS, actionForKey } from '../src/ui/actions'

const VIEW_W = 427
const VIEW_H = 240

function onCanvas(x: number, y: number, pose: { x: number; y: number; zoom: number }, pad = 0): boolean {
  const sx = (x - pose.x) * pose.zoom + VIEW_W / 2
  const sy = (y - pose.y) * pose.zoom + VIEW_H / 2
  return sx >= pad && sx <= VIEW_W - pad && sy >= pad && sy <= VIEW_H - pad
}

describe('fit-both travel zoom', () => {
  test('the fitted zoom keeps both bodies inside the canvas at every leg sample', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 0.9, y: 0.25 }
    const zoom = fitTravelZoom([a, b], VIEW_W, VIEW_H, 27000, 1)
    expect(zoom).toBeLessThan(27000)

    const out = new CloseGlide()
    out.start({ x: a.x, y: a.y, zoom: 27000 }, a.x, a.y, zoom, 0, 150, true)
    let pose = { x: a.x, y: a.y, zoom: 27000 }
    for (let t = 0; t <= 150; t += 10) {
      const p = out.step(t, a.x, a.y)
      if (p !== null) {
        pose = p
      }
      expect(onCanvas(a.x, a.y, pose, TRAVEL_EDGE_MARGIN_PX - 1)).toBe(true)
    }

    const across = new CloseGlide()
    across.start(pose, b.x, b.y, zoom, 0, 200, true)
    for (let t = 0; t <= 200; t += 5) {
      const p = across.step(t, b.x, b.y)
      if (p === null) {
        break
      }
      expect(onCanvas(a.x, a.y, p, 0)).toBe(true)
      expect(onCanvas(b.x, b.y, p, 0)).toBe(true)
    }
  })

  test('zoom is not reduced when both bodies already fit at the current zoom', () => {
    expect(fitTravelZoom([{ x: 0, y: 0 }, { x: 0.01, y: 0 }], VIEW_W, VIEW_H, 500, 1)).toBe(500)
  })

  test('a single point never changes the zoom', () => {
    expect(fitTravelZoom([{ x: 4, y: 4 }], VIEW_W, VIEW_H, 900, 1)).toBe(900)
  })
})

describe('applyBody timing', () => {
  test('the selection moves only when the travel arrives, not on the zoom-out leg', () => {
    expect(travelPhase('out')).toEqual({ next: 'across', applySelection: false })
    expect(travelPhase('across')).toEqual({ next: 'arrive', applySelection: true })
  })
})

describe('edge marker target', () => {
  test('a parent to the right of the canvas gives a point on the right inset, pointing right', () => {
    const hit = edgeTargetOf(900, 120, VIEW_W, VIEW_H, 14)
    expect(hit).not.toBeNull()
    expect(hit!.x).toBeCloseTo(VIEW_W - 14, 6)
    expect(hit!.y).toBeCloseTo(120, 6)
    expect(hit!.dx).toBeCloseTo(1, 9)
    expect(hit!.dy).toBeCloseTo(0, 9)
  })

  test('a parent up and to the left points that way from the canvas centre', () => {
    const hit = edgeTargetOf(-400, -120, VIEW_W, VIEW_H, 14)
    expect(hit).not.toBeNull()
    expect(hit!.dx).toBeLessThan(0)
    expect(hit!.dy).toBeLessThan(0)
    expect(hit!.x).toBeGreaterThanOrEqual(14 - 1e-9)
    expect(hit!.y).toBeGreaterThanOrEqual(14 - 1e-9)
  })

  test('a parent on canvas gives no edge marker', () => {
    expect(edgeTargetOf(200, 110, VIEW_W, VIEW_H, 14)).toBeNull()
  })
})

describe('up to parent key', () => {
  test('K and k map to the parent action with a labelled hotkey', () => {
    expect(actionForKey('k')).toBe('toParent')
    expect(actionForKey('K')).toBe('toParent')
    expect(ACTION_LABELS.toParent.hotkey).toBe('K')
  })
})
