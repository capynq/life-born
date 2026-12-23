import { describe, expect, test } from 'bun:test'
import { BANG_HOLD } from '../src/app/bangHold.constants'
import { BangStage, rollKeyFrom } from '../src/app/bangStage'
import { PaceControl } from '../src/app/paceControl'
import type { CivHold } from '../src/app/civHold'
import { FIXED_ROLL } from '../src/render/bang/bangRoll.constants'
import { BangFx } from '../src/render/bangFx'
import { Camera } from '../src/render/camera'
import { SceneRenderer } from '../src/render/scene'
import { Kind } from '../src/sim/bodies'
import { SpeedControl } from '../src/ui/speed'
import { holdTip } from '../src/ui/clockDock'

const FAST = 16
const TICK = 1 / 60
const PERIOD = 1000
const COUNT = 400

type Frame = Parameters<BangStage['step']>[0]

function frameAt(epochTime: number, epoch: 'singularity' | 'cosmos' = 'cosmos'): NonNullable<Frame> {
  const place = (k: number, by: number): number => ((Math.sin(k * by) + 1) / 2) * PERIOD
  const x = Float64Array.from({ length: COUNT }, (_, k) => place(k, 12.9898))
  const y = Float64Array.from({ length: COUNT }, (_, k) => place(k, 78.233))
  const rest = new Float64Array(COUNT)
  return { epoch, epochTime, count: COUNT, x, y, vx: rest, vy: rest, mass: new Float64Array(COUNT).fill(1), period: PERIOD } as unknown as NonNullable<Frame>
}

function rig(pick = 1) {
  const speed = new SpeedControl(pick)
  const stage = new BangStage(FIXED_ROLL, speed)
  const sent: number[] = []
  const pace = new PaceControl({ client: { setSpeed: (rate) => sent.push(rate), setPace: () => undefined }, speed, hold: () => null })
  let release = (): void => undefined
  const civ = { rate: () => null, info: null, release: () => undefined } as unknown as CivHold
  const client: { onFrame: ((frame: NonNullable<Frame>) => void) | null } = { onFrame: null }
  stage.hold.join({ pace, speed, client, controls: { onRelease: (action) => { release = action } }, civ: () => civ })
  let wall = 10
  let world = 0
  const run = (seconds: number): void => {
    for (let k = 0; k < Math.round(seconds / TICK); k++) {
      wall += TICK
      pace.step(true)
      world += TICK * pace.rate
      stage.step(frameAt(world), wall, pace.rate)
    }
  }
  return { speed, stage, pace, sent, client, run, release: () => release(), world: () => world, jump: (s: number, worldS: number) => { wall += s; world += worldS; stage.step(frameAt(world), wall, pace.rate) } }
}

describe('the draw of a start', () => {
  test('two starts of one address differ, a given number is kept', () => {
    expect(rollKeyFrom('?seed=7')).not.toBe(rollKeyFrom('?seed=7'))
    expect(rollKeyFrom('?seed=7&bangroll=28')).toBe(28)
    expect(rollKeyFrom('?bangroll=0')).toBe(0)
    expect(rollKeyFrom('?bangroll=lots')).toBeGreaterThanOrEqual(0)
  })
})

describe('the clock of the world while the Big Bang plays', () => {
  test('a fast pick is held at the default rate until the plasma has cleared, then comes back', () => {
    const r = rig(FAST)
    r.stage.fx.press(0)
    r.pace.step(true)
    expect(r.pace.rate).toBe(BANG_HOLD.rate)
    r.run(BANG_HOLD.untilS - 0.5)
    expect(r.pace.rate).toBe(BANG_HOLD.rate)
    expect(r.pace.holding).toBe(BANG_HOLD.rate)
    expect(r.stage.hold.view?.rate).toBe(BANG_HOLD.rate)
    r.run(1)
    expect(r.pace.rate).toBe(FAST)
    expect(r.stage.hold.view).toBeNull()
  })

  test('it holds without a gap from the press over the bang to the first frame, and from the load when the page bangs alone', () => {
    const speed = new SpeedControl(FAST)
    const stage = new BangStage(FIXED_ROLL, speed)
    expect(stage.hold.rate()).toBeNull()
    stage.fx.press(0)
    expect(stage.hold.rate()).toBe(BANG_HOLD.rate)
    stage.fx.bang(1500)
    expect(stage.hold.rate()).toBe(BANG_HOLD.rate)
    stage.step(frameAt(0), 1, 1)
    expect(stage.hold.rate()).toBe(BANG_HOLD.rate)
    expect(new BangStage(FIXED_ROLL, speed, true).hold.rate()).toBe(BANG_HOLD.rate)
  })

  test('the default pick is not held, and nothing is before the press', () => {
    const r = rig()
    r.run(2)
    expect(r.stage.hold.view).toBeNull()
    const waiting = rig(FAST)
    waiting.pace.step(false)
    expect(waiting.pace.rate).toBe(FAST)
  })

  test('a pick made while held wins, and so does a click on the mark', () => {
    const picked = rig()
    picked.run(1)
    picked.speed.faster()
    picked.pace.sync()
    expect(picked.pace.rate).toBe(BANG_HOLD.rate)
    picked.run(0.5)
    picked.speed.faster()
    picked.pace.sync()
    expect(picked.pace.rate).toBeGreaterThan(BANG_HOLD.rate)
    const clicked = rig(FAST)
    clicked.run(1)
    clicked.release()
    expect(clicked.pace.rate).toBe(FAST)
    clicked.run(1)
    expect(clicked.pace.rate).toBe(FAST)
  })

  test('any pick made while held lets go, slower and a reset too', () => {
    const picks: ((speed: SpeedControl) => void)[] = [(speed) => speed.slower(), (speed) => speed.faster(), (speed) => speed.reset()]
    for (const pick of picks) {
      const r = rig(FAST)
      r.run(1)
      expect(r.pace.rate).toBe(BANG_HOLD.rate)
      pick(r.speed)
      r.pace.sync()
      r.speed.setRate(FAST)
      r.pace.sync()
      expect(r.stage.hold.view).toBeNull()
      expect(r.pace.rate).toBe(FAST)
    }
  })

  test('the frames of a page that draws nothing let go once the world is past the plasma', () => {
    const r = rig(FAST)
    r.stage.fx.press(0)
    r.pace.step(true)
    r.client.onFrame?.(frameAt(BANG_HOLD.untilS - 1))
    expect(r.pace.rate).toBe(BANG_HOLD.rate)
    const before = r.sent.length
    r.client.onFrame?.(frameAt(BANG_HOLD.untilS + 0.5))
    expect(r.pace.rate).toBe(FAST)
    expect(r.sent.length).toBe(before + 1)
    r.client.onFrame?.(frameAt(BANG_HOLD.untilS + 1))
    expect(r.sent.length).toBe(before + 1)
    expect(r.stage.hold.view).toBeNull()
  })

  test('a pause during the press leaves the point where it waits', () => {
    const r = rig()
    const camera = new Camera()
    camera.setView(240, 160)
    r.stage.fx.press(0)
    const at = (wallS: number, rate: number): number => {
      r.stage.step(frameAt(0, 'singularity'), wallS, rate)
      return r.stage.point(wallS * 1000, false, null, camera, TICK, false).gather
    }
    expect(at(1, 1)).toBeGreaterThan(0.5)
    expect(at(10, 0)).toBe(0)
    expect(at(10.1, 1)).toBe(1)
  })

  test('the bang waits for the patterns, however long the dark has lasted', () => {
    let ready = false
    const fx = new BangFx(100, 100, () => ready)
    expect(fx.poll(0)).toBe(false)
    fx.press(0)
    expect(fx.poll(500)).toBe(false)
    ready = true
    expect(fx.poll(500)).toBe(true)
    expect(fx.poll(600)).toBe(false)
  })

  test('the mark names it in words that fit the other holds', () => {
    const r = rig(FAST)
    r.run(1)
    const view = r.stage.hold.view
    expect(view === null ? '' : holdTip(view, FAST)).toMatch(/^Held for the newborn light and matter: their first moments would pass in a blink at /)
  })
})

describe('the show over a page', () => {
  test('it starts with the first frame of the new universe, stops with a pause and is dropped when over', () => {
    const r = rig()
    r.stage.step(frameAt(4, 'singularity'), 9, 1)
    expect(r.stage.age).toBeNull()
    r.run(3)
    expect(r.stage.age ?? 0).toBeCloseTo(3, 1)
    const before = r.stage.age
    r.speed.togglePause()
    r.pace.sync()
    r.run(2)
    expect(r.stage.age).toBe(before)
    r.speed.togglePause()
    r.pace.sync()
    r.run(45)
    expect(r.stage.age).toBeNull()
    const camera = new Camera()
    camera.setView(120, 80)
    expect(r.stage.scene(camera, false)).toBeUndefined()
  })

  test('a save made at 30 s joins at the ripples, one made at 60 s shows nothing', () => {
    const at = (s: number): BangStage => {
      const stage = new BangStage(FIXED_ROLL, new SpeedControl(1))
      stage.step(frameAt(s), 5, 1)
      return stage
    }
    expect(at(30).age).toBe(30)
    expect(at(60).age).toBeNull()
  })

  test('a page that was out of sight catches up with its world', () => {
    const r = rig()
    r.run(2)
    r.jump(20, 20)
    expect(r.stage.age ?? 0).toBeGreaterThan(21)
  })

  test('once the plasma has cleared it keeps up with a fast clock, so the first star is not born among embers', () => {
    const r = rig(FAST)
    r.run(BANG_HOLD.untilS)
    r.run(2)
    expect(r.stage.age ?? 99).toBeGreaterThan(18)
  })

  test('the point turns to the pointer without a jump and back', () => {
    const stage = new BangStage(FIXED_ROLL, new SpeedControl(1))
    const camera = new Camera()
    camera.setView(240, 160)
    let last = 0
    for (let k = 0; k < 120; k++) {
      const { hover } = stage.point(k * 16, k < 60, { x: 130, y: 80 }, camera, 0.016, false)
      expect(Math.abs(hover - last)).toBeLessThan(0.05)
      last = hover
      if (k === 59) {
        expect(hover).toBeGreaterThan(0.85)
      }
    }
    expect(last).toBeLessThan(0.1)
  })
})

describe('the scene with a Big Bang in it', () => {
  const EMPTY = { count: 0, kind: [], x: [], y: [], radius: [], mass: [], id: [], flags: [] } as unknown as Parameters<SceneRenderer['draw']>[0]
  const GAS = { count: 900, kind: new Array(900).fill(Kind.Dust), x: Array.from({ length: 900 }, (_, k) => ((k % 30) - 15) * 33), y: Array.from({ length: 900 }, (_, k) => (Math.floor(k / 30) - 15) * 33), radius: new Array(900).fill(1), mass: new Array(900).fill(1), id: Array.from({ length: 900 }, (_, k) => k + 1), flags: new Array(900).fill(0) } as unknown as typeof EMPTY
  const draw = (age: number | null, clouds: 'off' | 'normal', bodies = EMPTY) => {
    const scene = new SceneRenderer(240, 160, 3)
    scene.cloudLevel = clouds
    const camera = new Camera()
    camera.setView(240, 160)
    camera.setPeriod(PERIOD)
    camera.zoom = 0.24
    const stage = new BangStage(FIXED_ROLL, new SpeedControl(1))
    if (age !== null) {
      stage.step(frameAt(0), 1, 1)
      stage.step({ ...frameAt(age) }, 3, 1)
    }
    scene.draw(bodies, camera, { epoch: 'cosmos', time: age ?? 0, realTime: 1, showDarkMatter: false, opening: stage.scene(camera, false) })
    return { pixels: Uint8Array.from(scene.fb.pixels), backdrop: scene.clouds.hasBackdrop }
  }
  const share = (a: Uint8Array, b: Uint8Array): number => a.reduce((n, v, k) => n + (v === b[k] ? 0 : 1), 0) / a.length

  test('the plasma fills the screen with the clouds on or off, and only soft light needs them', () => {
    for (const clouds of ['off', 'normal'] as const) {
      const plain = draw(null, clouds)
      expect(plain.backdrop).toBe(false)
      const hot = draw(3, clouds)
      expect(share(hot.pixels, plain.pixels)).toBeGreaterThan(0.95)
      expect(hot.backdrop).toBe(clouds === 'normal')
    }
  })

  test('gas drawn as dots does not speckle the plasma, and shows once that is gone', () => {
    const dots = share(draw(null, 'off', GAS).pixels, draw(null, 'off').pixels)
    expect(dots).toBeGreaterThan(0.005)
    expect(share(draw(3, 'off', GAS).pixels, draw(3, 'off').pixels)).toBeLessThan(dots / 20)
    expect(share(draw(38, 'off', GAS).pixels, draw(38, 'off').pixels)).toBeGreaterThan(dots / 2)
  })

  test('nothing of it is left at a minute', () => {
    const after = draw(60, 'normal')
    expect(after.pixels).toEqual(draw(null, 'normal').pixels)
    expect(after.backdrop).toBe(false)
  })
})
