import { describe, expect, test } from 'bun:test'
import type { CivInfo } from '../src/app/civBook'
import { WatchMode, type WatchDeps } from '../src/app/watchMode'
import { withStubDom } from './helpers/stubDom'

interface Stage {
  mode: WatchMode
  at: { now: number; star: number; paused: boolean }
  civs: Map<number, CivInfo>
  /* The people ends, with these peoples risen from it. */
  end(heirs: readonly number[]): void
  /* The player picks a star. */
  pick(star: number): void
  step(ms: number): void
}

const info = (id: number, parent: number): CivInfo => ({ id, parent, born: 500, lights: 3, stage: 5, stageYear: 0, flags: 0, homeHost: 10, slot: 1 }) as unknown as CivInfo

function withWatch(run: (s: Stage) => void): void {
  const g = globalThis as { window?: unknown }
  const held = g.window
  let input: () => void = () => {}
  g.window = { addEventListener: (type: string, act: () => void) => void (type === 'pointerdown' && (input = act)) }
  try {
    withStubDom((ui) => {
      const at = { now: 1000, star: 10, paused: false }
      const civs = new Map([[1, info(1, -1)]])
      const epitaphs = new Map<number, { ended: number; born: number }>()
      const node = (): HTMLElement => document.createElement('div')
      const deps = {
        seed: 1,
        ui: ui as unknown as HTMLElement,
        tips: { owns: () => false, hide: () => {}, clear: () => {} },
        book: { civs, epitaphs, worldYear: 500, indexOfSys: new Map() },
        timeline: { revOf: () => 0 },
        client: { latest: null },
        presence: { pick: () => {}, targetOf: () => null, hueOf: () => '', emblemOf: () => '', picked: -1, biggest: () => 1 },
        focus: () => {},
        civTab: () => {},
        held: () => true,
        speed: { get paused() { return at.paused }, effective: 1, isLocked: false, setRate: () => {} },
        syncSpeed: () => {},
        selector: { snapshot: () => ({ star: at.star, planet: null, galaxy: null, following: true }), planet: null },
        cam: { busy: () => true, flyToSelection: () => {} },
        camera: { zoom: 1 },
        reduced: () => false,
        now: () => at.now,
        card: { life: { isOpen: true, ends: node(), acts: node(), peopleShown: -1, sideKey: () => ({ url: '', tip: '' }) }, spot: { measure: () => {} } },
        peopleOf: () => ({}),
      } as unknown as WatchDeps
      const mode = new WatchMode(deps)
      const step = (ms: number): void => {
        at.now += ms
        mode.step()
      }
      mode.start(1)
      step(16)
      step(1000)
      run({
        mode,
        at,
        civs,
        step,
        end: (heirs) => {
          civs.delete(1)
          epitaphs.set(1, { ended: 500, born: 0 })
          heirs.forEach((id) => civs.set(id, info(id, 1)))
        },
        pick: (star) => {
          at.now += 16
          input()
          at.star = star
        },
      })
    })
  } finally {
    g.window = held
  }
}

describe('a pick made while a people is watched', () => {
  test('ends the watching, also while the people is ending, with heirs or without, and while the clock stands', () => {
    for (const heirs of [[], [7, 8]]) {
      for (const paused of [false, true]) {
        withWatch((s) => {
          s.end(heirs)
          s.at.paused = paused
          s.step(16)
          expect(s.mode.watched).toBe(1)
          s.pick(44)
          s.step(16)
          expect(s.mode.active).toBe(false)
        })
      }
    }
  })

  test('ends it while the life line fades', () => {
    withWatch((s) => {
      s.end([])
      for (let k = 0; k < 6; k++) {
        s.step(1000)
      }
      expect(s.mode.active).toBe(true)
      s.pick(44)
      s.step(16)
      expect(s.mode.active).toBe(false)
    })
  })

  test('left alone, watching passes to the largest heir, and a star that dies by itself is taken as the new view', () => {
    withWatch((s) => {
      s.end([7])
      s.at.star = 45
      s.step(16)
      expect(s.mode.watched).toBe(1)
      for (let k = 0; k < 4; k++) {
        s.step(1000)
      }
      expect(s.mode.watched).toBe(7)
    })
  })
})
