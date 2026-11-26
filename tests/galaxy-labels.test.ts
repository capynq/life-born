import { describe, expect, test } from 'bun:test'
import { layoutGalaxyLabels, FORMING_LABEL_MAX, LABEL_FADE_CALLS, LABEL_GRACE_CALLS, type LabelView } from '../src/galaxies/labels'
import type { Galaxy } from '../src/galaxies/tracker'

function galaxy(uid: number, extra: Partial<Galaxy> = {}): Galaxy {
  return { uid, name: `G${uid}`, count: 9, radius: 400, cx: 0, cy: 0, ...extra } as unknown as Galaxy
}

const view: LabelView = {
  zoom: 0.05,
  viewW: 800,
  viewH: 600,
  worldToScreenX: (wx) => 400 + wx,
  worldToScreenY: (wy) => 300 + wy,
}

function run(galaxies: Galaxy[], keepUid: number | null = null): ReturnType<typeof layoutGalaxyLabels> {
  return layoutGalaxyLabels(galaxies, view, [], undefined, keepUid)
}

function settleLabels(galaxies: Galaxy[], keepUid: number | null = null): void {
  for (let k = 0; k < LABEL_FADE_CALLS; k++) {
    run(galaxies, keepUid)
  }
}

describe('galaxy labels wait until established', () => {
  test('an unestablished galaxy gets a dim forming label with no name, an established one its name', () => {
    const plain = galaxy(1, { established: false })
    const settled = galaxy(2, { established: true })
    settleLabels([plain, settled])
    const labels = run([plain, settled])
    expect(labels.map((l) => [l.uid, l.name, l.forming])).toEqual([[2, 'G2', false], [1, 'forming', true]])
  })

  test('forming labels never take a place from an established one and are capped', () => {
    const young = Array.from({ length: 10 }, (_, k) => galaxy(10 + k, { established: false, stars: 99 }))
    const settled = galaxy(2, { established: true, stars: 1 })
    const labels = run([...young, settled])
    expect(labels[0].uid).toBe(2)
    expect(labels.filter((l) => l.forming).length).toBeLessThanOrEqual(FORMING_LABEL_MAX)
  })

  test('forming labels are left out at the far zoom', () => {
    const young = galaxy(11, { established: false })
    expect(layoutGalaxyLabels([young], view, [], undefined, null, [], true)).toEqual([])
  })

  test('a galaxy with no established flag keeps its label', () => {
    expect(run([galaxy(3)]).map((l) => l.uid)).toEqual([3])
  })

  test('the selected or followed galaxy keeps its label even before it is established', () => {
    const unsettled = galaxy(4, { established: false })
    expect(run([unsettled]).map((l) => l.forming)).toEqual([true])
    expect(run([unsettled], 4).map((l) => [l.uid, l.name, l.forming])).toEqual([[4, 'G4', false]])
  })

  test('a label fades in over the first calls and reaches full alpha', () => {
    const g = galaxy(5, { established: true })
    const first = run([g])[0].alpha
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan(0.1)
    settleLabels([g])
    const full = run([g])[0].alpha
    expect(full).toBeGreaterThan(first)
    expect(run([g])[0].alpha).toBeCloseTo(full, 9)
  })

  test('a label dropped for a call or two keeps its fade level when it returns', () => {
    const g = galaxy(6, { established: true })
    settleLabels([g])
    expect(run([])).toEqual([])
    expect(run([])).toEqual([])
    expect(run([g])[0].alpha).toBeGreaterThan(0.9)
  })

  test('a label gone past the grace window fades in again from the start', () => {
    const g = galaxy(6, { established: true })
    settleLabels([g])
    for (let k = 0; k <= LABEL_GRACE_CALLS; k++) {
      run([])
    }
    expect(run([g])[0].alpha).toBeLessThan(0.1)
  })
})
