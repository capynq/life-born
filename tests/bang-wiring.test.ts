import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BangStage } from '../src/app/bangStage'
import { Opening } from '../src/app/opening'
import { DrawPhase, type DrawPhaseDeps } from '../src/app/phases/drawPhase'
import type { TickContext } from '../src/app/tickContext'
import { FIXED_ROLL } from '../src/render/bang/bangRoll.constants'
import { Camera } from '../src/render/camera'
import { SpeedControl } from '../src/ui/speed'

const COUNT = 50
const PERIOD = 1000

const column = (by: number): Float64Array => Float64Array.from({ length: COUNT }, (_, k) => ((Math.sin(k * by) + 1) / 2) * PERIOD)
const frame = { epoch: 'cosmos', epochTime: 0, time: 0, count: COUNT, x: column(12.9898), y: column(78.233), vx: new Float64Array(COUNT), vy: new Float64Array(COUNT), mass: new Float64Array(COUNT).fill(1), period: PERIOD, hubble: 0, scale: 1, galaxies: new Float64Array(0) }

function composing(view: object = { count: 0, x: [], y: [] }, firstLight: object | null = null) {
  const camera = new Camera()
  camera.setView(240, 160)
  camera.setPeriod(PERIOD)
  const stage = new BangStage(FIXED_ROLL, new SpeedControl(1))
  const nothing = (): undefined => undefined
  const pace = { rate: 1 }
  const deps = {
    camera,
    cam: { riding: false, touch: nothing, rideMarker: nothing },
    selection: { id: null },
    opening: Object.assign(Object.create(Opening.prototype), { stage, firstLight, finale: { streakLook: nothing, twinkle: nothing } }),
    fateDirector: { borderFade: nothing },
    galaxyWatch: { sel: null },
    galaxyLabels: { hovered: null },
    habitability: {},
    overlayPrefs: { enabled: false },
    milestones: { has: () => false, notify: nothing },
    flags: { darkMatter: false },
    closeUp: { beginFrame: nothing, sceneSubject: () => null, worlds: {} },
    pace,
    input: { pointer: null },
    civs: { scene: () => null, seen: false },
    civPage: { view: false },
    lookup: {},
    impacts: { look: { set: undefined } },
  }
  const phase = new DrawPhase(deps as unknown as DrawPhaseDeps)
  const tick = (realTime: number, shown: object = frame): TickContext => {
    const c = { at: realTime * 1000, realTime, elapsedMs: 16, frame: shown, epoch: 'cosmos', haloRows: [], view, systemTime: 0, galaxiesImaged: [], selected: undefined, hover: undefined, labelStarId: undefined, overSingularity: false, spin: 0, index: -1, hoverIndex: -1 } as unknown as TickContext
    phase.compose(c)
    return c
  }
  return { stage, pace, tick }
}

describe('the Big Bang in the page', () => {
  test('composing the picture steps the show before it is drawn', () => {
    const { stage, tick } = composing()
    expect(stage.age).toBeNull()
    expect(tick(1).sceneState.opening?.age).toBe(0)
    expect(tick(1.05).sceneState.opening?.age ?? 0).toBeCloseTo(0.05, 6)
  })

  test('the first light sits on its star as this tick draws it, not where the sim has it', () => {
    const view = { count: 1, id: [7], x: [30], y: [20] }
    const { tick } = composing(view, { id: 7, born: 0.5, x: 0, y: 0 })
    const simmed = { ...frame, id: Int32Array.from({ length: COUNT }, (_, k) => (k === 3 ? 7 : 100 + k)) }
    const light = tick(1, simmed).sceneState.firstLight
    expect(light?.x).toBeCloseTo(view.x[0], 6)
    expect(light?.y).toBeCloseTo(view.y[0], 6)
  })

  test('the picture is told of the pause by the commanded rate, however slow the clock', () => {
    const { pace, tick } = composing()
    pace.rate = 1e-7
    expect([tick(1), tick(9)].map((c) => c.sceneState.paused)).toEqual([false, false])
    pace.rate = 0
    expect(tick(10).sceneState.paused).toBe(true)
  })

  test('the hold joins the one clock after the hold for a civilisation is on it', () => {
    const main = readFileSync(join(import.meta.dir, '../src/main.ts'), 'utf8')
    const civHold = main.indexOf('civPage.attachWatch(')
    const bang = main.indexOf('opening.stage.hold.join({ pace, speed, controls, client, civ: () => civPage.hold })')
    expect(civHold).toBeGreaterThan(0)
    expect(bang).toBeGreaterThan(civHold)
  })
})
