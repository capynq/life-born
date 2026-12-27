import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { Touch } from '../src/app/touch/touch'
import { ART_SCALE } from '../src/config'
import { bangTiles } from '../src/render/bang/bangTiles'
import type { MenuStage } from '../src/render/menu/menuStage'
import { PilotScene } from '../src/render/menu/pilot/pilotScene'
import { TouchScene } from '../src/render/touch/touchScene'

const globals = globalThis as unknown as Record<string, unknown>
const NAMES = ['window', 'requestAnimationFrame', 'cancelAnimationFrame'] as const
const held = NAMES.map((name) => globals[name])
const DT = 1 / 60

let frames: ((now: number) => void)[] = []
let heard = new Map<string, (event: unknown) => void>()
let page = { innerWidth: 1200, innerHeight: 780 }

beforeEach(() => {
  frames = []
  heard = new Map()
  page = Object.assign({ addEventListener: (type: string, act: (event: unknown) => void) => heard.set(type, act), removeEventListener: (type: string) => heard.delete(type) }, { innerWidth: 1200, innerHeight: 780 })
  globals.window = page
  globals.requestAnimationFrame = (act: (now: number) => void) => frames.push(act)
  globals.cancelAnimationFrame = () => void (frames = [])
  while (!bangTiles.whole) {
    bangTiles.step(50)
  }
})
afterEach(() => NAMES.forEach((name, k) => void (globals[name] = held[k])))

/* The scene on a page of that size; nothing is painted. */
function played(mouse = true) {
  const stage = { width: 400, height: 260, resize: (w: number, h: number) => Object.assign(stage, { width: w / ART_SCALE, height: h / ART_SCALE }), whole: () => undefined }
  const card = { cx: 105, cy: 140, w: 183, h: 211, wake: 1 }
  const pilot = new PilotScene()
  pilot.fit(card)
  const scene = new TouchScene(pilot, card, stage)
  let gone = 0
  const touch = new Touch({ canvas: { style: {} } as HTMLElement, stage: stage as unknown as MenuStage, scene, time: 0, roll: 0, calm: false, mouse, gone: () => void gone++ })
  touch.run()
  let now = performance.now()
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += DT) {
      now += DT * 1000
      frames.splice(0).forEach((act) => act(now))
    }
  }
  /* A press so many shares of the view's height to the right of its middle. */
  const press = (aside: number): void => heard.get('pointerdown')?.({ button: 0, clientX: page.innerWidth / 2 + aside * page.innerHeight, clientY: page.innerHeight / 2 })
  return { touch, scene, stage, run, press, gone: () => gone }
}

describe('the scene of the touch on its page', () => {
  test('a view of another size gets a hole, a press and a pilot of its own size', () => {
    const { touch, scene, stage, run, press } = played()
    run(3)
    const was = scene.shadow / stage.height
    Object.assign(page, { innerWidth: 2400, innerHeight: 1560 })
    heard.get('resize')?.({})
    run(1)
    expect(scene.shadow / stage.height).toBeCloseTo(was, 2)
    press(was * 1.2)
    run(0.1)
    expect(touch.state.press()).toBe(false)
    touch.end()
  })

  test('is pressed wherever the pointer is', () => {
    const { touch, run, press } = played()
    run(1.5)
    press(0.6)
    run(0.1)
    expect(touch.state.reaching).toBe(true)
    touch.end()
  })

  test('without the mouse a click or another key only nudges the hint, and Space has him go', () => {
    const { touch, run, press } = played(false)
    run(1.5)
    press(0)
    expect([touch.state.nudge, touch.state.reaching]).toEqual([1, false])
    run(1)
    expect(touch.state.nudge).toBe(0)
    const key = (code: string): void => heard.get('keydown')?.({ key: code, preventDefault: () => undefined })
    key('w')
    expect([touch.state.nudge, touch.state.reaching]).toEqual([1, false])
    key(' ')
    run(0.1)
    expect(touch.state.reaching).toBe(true)
    touch.end()
  })

  test('while an edge is dragged the hole is not made anew for every size', () => {
    const { touch, scene, run } = played()
    run(1)
    const seen = new Set<number>()
    for (let w = 1200; w < 1500; w += 15) {
      Object.assign(page, { innerWidth: w, innerHeight: w * 0.65 })
      heard.get('resize')?.({})
      run(DT)
      seen.add(scene.shadow)
    }
    run(1)
    seen.add(scene.shadow)
    expect(seen.size).toBeLessThanOrEqual(3)
    touch.end()
  })

  test('pressed before Story is there, he waits; it comes late, and the Big Bang is asked for once', async () => {
    const { touch, run, press } = played()
    run(1.5)
    press(0)
    run(6)
    let asked = 0
    const made = touch.through([undefined, undefined, undefined].values() as Iterator<undefined>)
    void touch.asked().then(() => asked++)
    await Bun.sleep(0)
    expect(asked).toBe(0)
    run(4)
    await made
    await Bun.sleep(0)
    expect(asked).toBe(1)
    touch.end()
  })

  test('a piece that fails is told, not swallowed, and the scene can still be taken away', async () => {
    const { touch, run, gone } = played()
    const fault = new Error('no canvas')
    const made = touch.through((function* (): Generator<undefined> {
      yield
      throw fault
    })()).catch((error: unknown) => error)
    run(1)
    expect(await made).toBe(fault)
    touch.end()
    touch.end()
    expect([gone(), heard.size, frames.length]).toEqual([1, 0, 0])
  })
})
