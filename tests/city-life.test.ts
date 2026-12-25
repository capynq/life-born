import { describe, expect, test } from 'bun:test'
import type { Light } from '../src/render/closer/bake/ask'
import { CORE_FRAME, frameFor, type CloserFrame } from '../src/render/closer/frame'
import type { CityWar } from '../src/render/closer/life/siege'
import { TownLife } from '../src/render/closer/life/townLife'
import { sampleCity } from '../src/render/closer/sample'
import { makeClouds } from '../src/render/closer/scene/clouds'
import { fairLight, shotOf, townHere } from '../src/render/closer/scene/townHere'
import type { TownScene } from '../src/render/closer/scene/townScene'
import { CAUSE, VIEW_H, VIEW_W, type CloserCity } from '../src/render/closer/types'
import { ERA, PURPOSE } from '../src/systems/world/config'

/* What moves in a city (LB-149): it lives by the time it is given and stands in the picture under it. */
const STEP = 1 / 15
const DAY = fairLight(0)
const NIGHT = fairLight(1)

const stood = (city: CloserCity, light = DAY, frame: CloserFrame = CORE_FRAME): TownScene => {
  const scene = townHere(city)
  scene.follow(city, null, frame, light, 0)
  return scene
}

function run(scene: TownScene, city: CloserCity, light: Light, seconds: number, still = false, from = 0, war: CityWar | null = null): Uint32Array {
  const out = new Uint32Array((scene.plate as { tones: Uint16Array }).tones.length)
  for (let t = from; t < from + seconds; t += STEP) {
    scene.life?.step(STEP, city, scene.layers as NonNullable<TownScene['layers']>, light, false)
  }
  scene.paint(from + seconds, 0, null, 0, out)
  scene.live(0, from + seconds, city, light, war, still, out)
  return out
}
const apart = (a: Uint32Array, b: Uint32Array): number => a.filter((v, i) => v !== b[i]).length

describe('the life of a town', () => {
  const town = sampleCity(0, ERA.industrial, PURPOSE.port)

  test('the same town at the same time looks the same, and while time stands nobody moves', () => {
    const scene = stood(town)
    const a = run(scene, town, DAY, 12)
    expect(apart(a, run(stood(town), town, DAY, 12))).toBe(0)
    const again = new Uint32Array(a.length)
    scene.paint(12, 0, null, 0, again)
    scene.live(0, 12, town, DAY, null, false, again)
    expect(apart(a, again)).toBe(0)
    expect(apart(a, run(scene, town, DAY, 1, false, 12))).toBeGreaterThan(50)
  })

  test('people are about by day and all but a few go in at night', () => {
    const scene = stood(town)
    run(scene, town, DAY, 60)
    const byDay = scene.life?.crowd.out ?? 0
    run(scene, town, NIGHT, 240, false, 60)
    const byNight = scene.life?.crowd.out ?? 0
    expect(byDay).toBeGreaterThan(80)
    expect(byNight).toBeLessThan(byDay * 0.3)
    expect(byNight).toBeGreaterThan(0)
  })

  test('one who walks behind a house is hidden by it', () => {
    const scene = stood(town)
    const plate = scene.plate as NonNullable<TownScene['plate']>
    const bare = new Uint32Array(plate.tones.length)
    scene.paint(0, 0, null, 0, bare)
    const out = bare.slice()
    const life = new TownLife(town.seed, scene.guide as NonNullable<TownScene['guide']>)
    for (let t = 0; t < 20; t += STEP) {
      life.step(STEP, town, scene.layers as NonNullable<TownScene['layers']>, DAY, false)
    }
    const near = { ...plate, rows: new Int16Array(plate.rows.length).fill(32767), ventCount: 0 }
    life.draw(near, out, town, scene.layers as NonNullable<TownScene['layers']>, DAY, 0, null)
    expect(apart(out, bare)).toBe(0)
    life.draw({ ...plate, ventCount: 0 }, out, town, scene.layers as NonNullable<TownScene['layers']>, DAY, 0, null)
    expect(apart(out, bare)).toBeGreaterThan(100)
  })

  test('an enemy camps on his own side, houses burn, and it all goes as the war does', () => {
    const war: CityWar = { seed: 3, devast: 0.5, toward: [0, 1], enemy: [255, 0, 255], alpha: 1 }
    const village = sampleCity(0, ERA.villages, PURPOSE.farming)
    const scene = stood(village)
    const calm = run(scene, village, DAY, 0)
    const at = (w: CityWar, still = false): Uint32Array => run(scene, village, DAY, 0, still, 5, w)
    const his = (px: Uint32Array): number[] => [...px.keys()].filter((i) => px[i] >>> 0 === 0xffff00ff)
    const camp = his(at(war))
    const middle = (scene.guide as NonNullable<TownScene['guide']>).cy
    expect(camp.length).toBeGreaterThan(20)
    expect(camp.every((i) => Math.floor(i / VIEW_W) > middle)).toBe(true)
    expect(apart(at(war), at(war))).toBe(0)
    expect(his(at({ ...war, toward: null }))).toEqual([])
    expect(apart(at({ ...war, toward: null }), calm)).toBeGreaterThan(200)
    expect(his(at({ ...war, alpha: 0.3 })).length).toBeLessThan(camp.length * 0.6)
    expect(apart(run(scene, village, DAY, 0, true, 5, war), run(scene, village, DAY, 0, true, 9, war))).toBe(0)
  })

  test('a dead town is empty and dark at every end, and the green grows over it', () => {
    for (const cause of [CAUSE.war, CAUSE.fall, CAUSE.plague, CAUSE.drowned, CAUSE.iced]) {
      const dead = sampleCity(0, ERA.space, PURPOSE.capital, { cause, ruinAge: 1e6 })
      const scene = stood(dead, NIGHT)
      run(scene, dead, NIGHT, 20)
      expect([scene.life?.crowd.out, scene.plate?.paneCount, scene.plate?.ventCount]).toEqual([0, 0, 0])
    }
    const at = (ruinAge: number): Uint32Array => shotOf(sampleCity(0, ERA.space, PURPOSE.capital, { cause: CAUSE.war, ruinAge }), DAY)
    const green = (px: Uint32Array): number => px.filter((v) => ((v >> 8) & 255) > (v & 255) * 1.08 && ((v >> 8) & 255) > ((v >> 16) & 255) * 1.08).length
    const [young, old] = [at(1e3), at(4e7)].map(green)
    expect(old).toBeGreaterThan(young * 1.1)
  }, 30_000)
})

describe('a picture larger than its core', () => {
  const WIDE: CloserFrame = { w: VIEW_W + 120, h: VIEW_H + 50, ox: 70, oy: 20 }

  test('the town is the same in every window, and a window that changes size draws as if it had opened at that size', () => {
    for (const city of [sampleCity(0, ERA.space, PURPOSE.port), sampleCity(3, ERA.mega, PURPOSE.port), sampleCity(0, ERA.kingdoms, PURPOSE.farming, { cause: CAUSE.iced, ruinAge: 1e7 })]) {
      const core = shotOf(city, DAY)
      const wide = shotOf(city, DAY, WIDE)
      let moved = 0
      for (let y = 0; y < VIEW_H; y++) {
        moved += apart(core.subarray(y * VIEW_W, (y + 1) * VIEW_W), wide.subarray((y + WIDE.oy) * WIDE.w + WIDE.ox, (y + WIDE.oy) * WIDE.w + WIDE.ox + VIEW_W))
      }
      expect(moved / core.length).toBeLessThan(0.02)
      const scene = stood(city)
      scene.follow(city, null, WIDE, DAY, 1)
      const out = new Uint32Array(wide.length)
      scene.paint(0, 0, null, 0, out)
      expect(apart(out, wide)).toBe(0)
    }
  }, 30_000)
})

test('a frame of a city at war costs the page under 2 ms at the common windows', () => {
  const clouds = makeClouds()
  const war: CityWar = { seed: 3, devast: 1, toward: [0, 1], enemy: [200, 60, 50], alpha: 1 }
  const lines: string[] = []
  const medians: number[] = []
  for (const [w, h] of [[1280, 800], [1440, 900], [1920, 969]]) {
    for (const [family, era] of [[0, ERA.industrial], [3, ERA.mega], [4, ERA.space]]) {
      const city = sampleCity(family, era, PURPOSE.capital)
      const guide = townHere(city).guide as NonNullable<TownScene['guide']>
      const { frame } = frameFor({ w, h, dpr: 1 }, guide.cx, guide.cy)
      const scene = stood(city, DAY, frame)
      const out = new Uint32Array(frame.w * frame.h)
      const times: number[] = []
      for (let k = 0; k < 160; k++) {
        const t0 = performance.now()
        scene.paint(k * STEP, 0.4, clouds, 0, out)
        scene.live(STEP, k * STEP, city, DAY, war, false, out)
        times.push(performance.now() - t0)
      }
      times.splice(0, 40)
      times.sort((a, b) => a - b)
      medians.push(times[60])
      lines.push(`${w}x${h} people ${family} age ${era}: median ${times[60].toFixed(2)} p95 ${times[114].toFixed(2)}`)
    }
  }
  console.log(lines.join('\n'))
  expect(Math.max(...medians)).toBeLessThan(2)
}, 60_000)
