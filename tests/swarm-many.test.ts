import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { hasLayout } from '../src/render/plateLattice'
import { LAYOUTS_A_DRAW } from '../src/render/plates.constants'
import { PLATE_TABLES } from '../src/render/plateTables'
import { SceneRenderer } from '../src/render/scene'
import { emptyScene } from '../src/render/territoryScene'
import type { BodyView } from '../src/render/view'
import { Kind } from '../src/sim/bodies'

PLATE_TABLES.finish()

const W = 480
const H = 300

function sceneOf(xs: number[], base: number, civView: boolean, zoom = 1): { draw: () => SceneRenderer } {
  const ids = Float64Array.from(xs, (_, k) => base + k)
  const n = xs.length
  const view = {
    count: n,
    kind: new Uint8Array(n).fill(Kind.Star),
    x: Float64Array.from(xs),
    y: new Float64Array(n),
    radius: new Float64Array(n).fill(0.4),
    mass: new Float64Array(n).fill(12),
    id: ids,
    flags: new Uint8Array(n),
    sysId: ids,
  } as unknown as BodyView
  const civ = emptyScene()
  civ.view = civView
  civ.swarms = new Map([...ids].map((id) => [id, { swarm: 0.8, civ: 4 }]))
  civ.swarmHue = new Map([[4, 2]])
  const scene = new SceneRenderer(W, H, 5)
  scene.cloudLevel = 'off'
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = zoom
  let frame = 0
  return {
    draw: () => {
      scene.draw(view, camera, { epoch: 'cosmos', time: 100, realTime: frame++ / 60, systemTime: 0, showDarkMatter: false, civ })
      return scene
    },
  }
}

const row = (n: number, from: number, step: number): number[] => Array.from({ length: n }, (_, k) => from + k * step)
const lit = (scene: SceneRenderer, x: number): boolean => scene.fb.pixels[(H / 2) * W + W / 2 + x] !== 0

describe('more new swarms than one draw lays out', () => {
  for (const civView of [false, true]) {
    test(`all of them get their plates within a few frames, and are plain stars until then (civilisations view ${civView ? 'on' : 'off'})`, () => {
      const xs = row(3 * LAYOUTS_A_DRAW - 4, -200, 20)
      const { draw } = sceneOf(xs, civView ? 910_000 : 900_000, civView)
      for (const want of [LAYOUTS_A_DRAW, 2 * LAYOUTS_A_DRAW, xs.length, xs.length]) {
        const scene = draw()
        expect(scene.plateCount).toBe(want)
        expect(scene.plates.size).toBe(want)
        expect(xs.every((x) => lit(scene, x))).toBe(true)
      }
    })

    test(`swarms off the screen take no place from the ones on it (civilisations view ${civView ? 'on' : 'off'})`, () => {
      const base = civView ? 930_000 : 920_000
      const away = row(3 * LAYOUTS_A_DRAW, 5000, 100)
      const { draw } = sceneOf([...away, 0, 40], base, civView)
      const scene = draw()
      expect(scene.plateCount).toBe(2)
      expect([...scene.plates.keys()]).toEqual([base + away.length, base + away.length + 1])
      expect(hasLayout(base)).toBe(false)
    })
  }

  test('at the system view too', () => {
    const { draw } = sceneOf([...row(3 * LAYOUTS_A_DRAW, 50, 5), 0], 940_000, false, 60)
    expect(draw().plates.has(940_000 + 3 * LAYOUTS_A_DRAW)).toBe(true)
  })
})
