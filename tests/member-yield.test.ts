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

  test('faint members are skipped only once the paint is nearly whole', () => {
    expect(yieldsOf(1, ids).modeOf(7, 1000, 1000, 1)).toBe(2)
    const half = yieldsOf(0.5, ids)
    expect(ids.every((id) => half.modeOf(id, 1000, 1000, 1) !== 2)).toBe(true)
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
