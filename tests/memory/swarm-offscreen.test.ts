import { expect, test } from 'bun:test'
import { Framebuffer } from '../../src/render/framebuffer'
import { PLATE_TABLES } from '../../src/render/plateTables'
import type { SceneState } from '../../src/render/sceneState'
import { SwarmStars } from '../../src/render/swarmStars'
import { emptyScene } from '../../src/render/territoryScene'
import type { BodyView } from '../../src/render/view'
import { Kind } from '../../src/sim/bodies'

PLATE_TABLES.finish()

test('a swarmed star far off the screen does not ask for its system, one on it does', () => {
  const stars = new SwarmStars(5)
  const civ = emptyScene()
  civ.swarms = new Map([[1, { swarm: 0.8, civ: 4 }]])
  civ.swarmHue = new Map([[4, 2]])
  const view = { count: 1, kind: [Kind.Star], x: [0], y: [0], radius: [0.4], mass: [12], id: [1], flags: [0], sysId: [1] } as unknown as BodyView
  const state = { epoch: 'cosmos', time: 100, realTime: 0, systemTime: 0, showDarkMatter: false } as unknown as SceneState
  const fb = new Framebuffer(160, 100)
  const specs = (stars as unknown as { specs: Map<number, unknown> }).specs
  stars.begin(civ, 1)
  expect(stars.draw(fb, view, 0, 1, 5000, 50, 60, state, 1, 1)).toBe(true)
  expect(specs.size).toBe(0)
  expect(stars.draw(fb, view, 0, 1, 80, 50, 60, state, 1, 1)).toBe(true)
  expect(specs.size).toBe(1)
})
