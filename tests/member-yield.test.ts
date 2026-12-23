import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { MemberYield } from '../src/render/memberYield'
import type { SceneState } from '../src/render/sceneState'

function stateOf(over: Partial<SceneState> = {}): SceneState {
  return { epoch: 'cosmos', time: 0, realTime: 0, ...over } as SceneState
}

function yieldsOf(share: number, ids: number[], over: Partial<SceneState> = {}): MemberYield {
  const camera = new Camera()
  camera.setView(400, 300)
  const y = new MemberYield()
  y.begin(new Map(ids.map((id) => [id, share])), stateOf(over), camera)
  return y
}

describe('member stars yield to a painted form', () => {
  const ids = Array.from({ length: 2000 }, (_, k) => k + 1)

  test('the yielded share follows the paint share', () => {
    for (const share of [0, 0.3, 0.7, 1]) {
      const y = yieldsOf(share, ids)
      const yielded = ids.filter((id) => y.modeOf(id, 1000, 1000, 50) !== 0).length / ids.length
      expect(Math.abs(yielded - share)).toBeLessThan(0.05)
    }
  })

  test('a star of no galaxy, the focused star and the labelled star stay as they are', () => {
    const y = yieldsOf(1, ids, { focusStarId: 5, labelStarId: 6 })
    expect(y.modeOf(5, 1000, 1000, 50)).toBe(0)
    expect(y.modeOf(6, 1000, 1000, 50)).toBe(0)
    expect(y.modeOf(99999, 1000, 1000, 50)).toBe(0)
    expect(y.modeOf(7, 1000, 1000, 50)).toBe(1)
  })

  test('a yielded star is left to the paint, a bright one stays as one pixel', () => {
    const y = yieldsOf(1, ids)
    expect(y.modeOf(7, 1000, 1000, 1)).toBe(2)
    expect(y.modeOf(7, 1000, 1000, 50)).toBe(1)
  })

  test('a star under a marker keeps its full dot', () => {
    const camera = new Camera()
    camera.setView(400, 300)
    const sx = camera.worldToScreenX(10)
    const sy = camera.worldToScreenY(20)
    const y = new MemberYield()
    y.begin(new Map([[7, 1]]), stateOf({ selected: { x: 10, y: 20, r: 3 } }), camera)
    expect(y.modeOf(7, sx, sy, 50)).toBe(0)
    expect(y.modeOf(7, sx + 20, sy, 50)).toBe(1)
  })
})

describe('what else lies on a painted form yields with its stars', () => {
  const area = { x: 200, y: 150, r: 40, q: 0.5, angle: 0, share: 1 }
  const onPaint = (over: Partial<SceneState> = {}, share = 1): MemberYield => {
    const camera = new Camera()
    camera.setView(400, 300)
    const y = new MemberYield()
    y.begin(new Map([[7, share]]), stateOf(over), camera, [{ ...area, share }])
    return y
  }

  test('a dead star of the galaxy stands back, one of no galaxy or the chosen one does not', () => {
    expect(onPaint().hidesRemnant(7, 1000, 1000)).toBe(true)
    expect(onPaint().hidesRemnant(8, 200, 150)).toBe(false)
    expect(onPaint({ focusStarId: 7 }).hidesRemnant(7, 1000, 1000)).toBe(false)
    expect(onPaint({}, 0).hidesRemnant(7, 1000, 1000)).toBe(false)
  })

  test('a lost world stands back only where the paint lies', () => {
    const y = onPaint()
    expect(y.hidesLost(9, 200, 150)).toBe(true)
    expect(y.hidesLost(9, 235, 150)).toBe(true)
    expect(y.hidesLost(9, 200, 185)).toBe(false)
    expect(y.hidesLost(9, 300, 150)).toBe(false)
    expect(onPaint({ focusStarId: 9 }).hidesLost(9, 200, 150)).toBe(false)
    const half = onPaint({}, 0.5)
    const hidden = Array.from({ length: 2000 }, (_, k) => half.hidesLost(k, 200, 150)).filter(Boolean).length
    expect(Math.abs(hidden / 2000 - 0.5)).toBeLessThan(0.05)
  })
})
