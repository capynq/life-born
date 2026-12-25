import { describe, expect, test } from 'bun:test'
import type { CivInfo } from '../src/app/civBook'
import { WatchMode, type WatchDeps } from '../src/app/watchMode'
import { withStubDom } from './helpers/stubDom'

interface Stage {
  mode: WatchMode
  at: { now: number; star: number; paused: boolean }
  civs: Map<number, CivInfo>
  /* The people ends, with these peoples risen from it. */
  /* The paces handed back at the end of a people. */
  given: number[]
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
      const given: number[] = []
      const epitaphs = new Map<number, { ended: number; born: number }>()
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
        slowed: () => false,
        ended: (before: number) => given.push(before),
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
        given,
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
  test('ends the watching, also while the clock stands; a star that dies by itself is taken as the new view', () => {
    for (const paused of [false, true]) {
      withWatch((s) => {
        s.at.paused = paused
        s.at.star = 45
        s.step(16)
        expect(s.mode.watched).toBe(1)
        s.pick(44)
        s.step(16)
        expect(s.mode.active).toBe(false)
      })
    }
  })

  test('the end of the people ends the watching at once and passes it to nobody, with heirs or without; the pick from before is given back once', () => {
    for (const heirs of [[], [7, 8]]) {
      withWatch((s) => {
        s.end(heirs)
        for (let k = 0; k < 10; k++) {
          s.step(1000)
          expect(s.mode.watched).toBe(-1)
        }
        expect(s.given).toEqual([1])
      })
    }
  })
})
