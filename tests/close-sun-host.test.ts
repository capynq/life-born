import { describe, expect, test } from 'bun:test'
import { CloseRigs, buildCloseScene } from '../src/render/closeScene'
import { Z0 } from '../src/render/closeup'
import { hostInViewShare } from '../src/render/closeSceneDraw'
import { generateSystem, starSystemSeed } from '../src/systems'

const SYS = 21

function sceneAt(zoom: number, view: number) {
  return buildCloseScene(new CloseRigs(), {
    starId: 1,
    spec: generateSystem(SYS),
    starSeed: starSystemSeed(SYS, 1),
    planetIndex: 0,
    moonIndex: -1,
    mass: 12,
    sunKind: 'star',
    zoom,
    time: 0,
    viewW: view,
    viewH: view,
    slots: { mask: 0, cut: 0, forming: 0 },
  })!
}

describe('one host star on screen', () => {
  test('the host\'s map star is in view, so its sky sun waits; once the star has left the screen the sun is drawn in full', () => {
    const near = sceneAt(Z0 * 1.2, 100000)
    expect(near.suns.length).toBe(1)
    expect(near.suns[0].alpha).toBe(0)
    const far = sceneAt(Z0 * 12, 60)
    expect(far.suns.length).toBe(1)
    expect(far.suns[0].alpha).toBeUndefined()
  })

  test('the share runs from 0 at the screen edge to 1 a handover band inside it, and is 0 off screen', () => {
    expect(hostInViewShare(-5, 50, 100, 100)).toBe(0)
    expect(hostInViewShare(0, 50, 100, 100)).toBe(0)
    expect(hostInViewShare(50, 50, 200, 200)).toBe(1)
    const half = hostInViewShare(20, 90, 400, 400)
    expect(half).toBeGreaterThan(0)
    expect(half).toBeLessThan(1)
  })
})
