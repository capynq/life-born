import { describe, expect, test } from 'bun:test'
import { PlanetResume, savedPlanetOf } from '../src/app/planetResume'
import type { PageState } from '../src/save/format'
import { SelectionControl, type SelectionControlDeps } from '../src/app/selectionControl'
import { Kind } from '../src/sim/bodies'
import { Selection } from '../src/ui/selection'
import { allocateFrame } from '../src/worker/frameData'

function control(kinds: number[]): { selector: SelectionControl; selection: Selection } {
  const frame = allocateFrame(8)
  frame.count = kinds.length
  kinds.forEach((kind, i) => {
    frame.id[i] = 10 + i
    frame.kind[i] = kind
    frame.sysId[i] = kind === Kind.Star ? 10 + i : -1
    frame.radius[i] = 0.0001
  })
  const selection = new Selection()
  const deps = {
    model: selection,
    galaxyWatch: { drop() {}, select() {}, sel: null },
    milestones: { markDone() {} },
    lookup: { systemAround: () => ({ planets: [] }) },
    names: { endingOf: () => undefined },
    client: { latest: frame },
    now: () => 0,
  } as unknown as SelectionControlDeps
  return { selector: new SelectionControl(deps), selection }
}

describe('a body chosen for its own close-up', () => {
  test('nothing is chosen until the close-up is entered, and a star is then its own body', () => {
    const { selector } = control([Kind.Star])
    selector.selectStar(10)
    expect(selector.self).toBe(false)
    expect(selector.bodyOfSelection()).toBeNull()
    expect(selector.starOfSelection()).not.toBeNull()
    selector.chooseSelf()
    expect(selector.self).toBe(true)
    expect(selector.bodyOfSelection()).toEqual({ starId: 10, planetIndex: null, moonIndex: null })
    expect(selector.starOfSelection()).toBeNull()
  })

  test('picking another body drops it, picking the same one keeps it', () => {
    const { selector } = control([Kind.Star, Kind.NeutronStar])
    selector.selectStar(10)
    selector.chooseSelf()
    selector.selectStar(10)
    expect(selector.self).toBe(true)
    selector.selectStar(11)
    expect(selector.self).toBe(false)
  })

  test('only bodies with a close-up of their own can be chosen, and a clear drops it', () => {
    const { selector } = control([Kind.Dust, Kind.BlackHole])
    selector.selectStar(10)
    expect(selector.selfIndex()).toBe(-1)
    selector.selectStar(11)
    expect(selector.selfIndex()).toBe(1)
    selector.chooseSelf()
    selector.clear('test')
    expect(selector.self).toBe(false)
  })
})

describe('a saved close-up of a body itself', () => {
  const view = (over: Partial<PageState['view']> = {}): PageState['view'] => ({ x: 1, y: 2, zoom: 8000, speed: 1, selectedBody: 10, following: true, self: true, ...over })

  function resume(saved: PageState['view'], kinds: number[]): { at: unknown[] } {
    const frame = allocateFrame(4)
    frame.count = kinds.length
    kinds.forEach((kind, i) => {
      frame.id[i] = 10 + i
      frame.kind[i] = kind
    })
    const calls: unknown[] = []
    const deps = {
      closeUp: {
        resumeAt: (body: unknown, zoom: number, locked: boolean): void => {
          calls.push({ body, zoom, locked })
        },
      },
      lookup: {
        systemAround: () => ({ planets: [] }),
        pairOf: () => null,
        focusWorld: (_b: unknown, _f: unknown, _t: number, out: { x: number; y: number }): boolean => {
          out.x = 1
          out.y = 2
          return true
        },
      },
      lost: () => false,
    }
    new PlanetResume(saved, deps as unknown as ConstructorParameters<typeof PlanetResume>[1]).restore(10, frame)
    return { at: calls }
  }

  test('it comes back locked on the same body', () => {
    expect(resume(view(), [Kind.NeutronStar]).at).toEqual([{ body: { starId: 10, planetIndex: null, moonIndex: null }, zoom: 8000, locked: true }])
  })

  test('it stays at the system view when the body is gone, no longer has a close-up, or was not locked', () => {
    expect(resume(view(), [Kind.Dust]).at).toEqual([])
    expect(resume(view({ following: false }), [Kind.NeutronStar]).at).toEqual([])
    expect(resume(view({ selectedBody: 99 }), []).at).toEqual([])
  })

  test('the field is written only while a body is chosen, so old saves and planet saves are unchanged', () => {
    const planetOnly = savedPlanetOf({ planet: { index: 1, name: 'x', moon: null } } as never, 10)
    expect(JSON.stringify(view({ planet: planetOnly, self: undefined }))).not.toContain('self')
  })
})
