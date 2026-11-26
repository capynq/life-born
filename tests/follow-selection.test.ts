import { describe, expect, test } from 'bun:test'
import { SelectionControl, type SelectionControlDeps } from '../src/app/selectionControl'
import { Kind } from '../src/sim/bodies'
import { Selection } from '../src/ui/selection'
import { allocateFrame } from '../src/worker/frameData'

function rig(): { selector: SelectionControl; selection: Selection; watch: { sel: { following: boolean } | null } } {
  const frame = allocateFrame(8)
  frame.count = 2
  for (let i = 0; i < 2; i++) {
    frame.id[i] = 10 + i
    frame.kind[i] = Kind.Star
    frame.sysId[i] = 10 + i
    frame.radius[i] = 0.0001
  }
  const selection = new Selection()
  const watch: { sel: { following: boolean } | null; drop(): void; setFollowing(on: boolean): void } = {
    sel: null,
    drop() {
      watch.sel = null
    },
    setFollowing(on) {
      if (watch.sel !== null) {
        watch.sel.following = on
      }
    },
  }
  const deps = {
    model: selection,
    galaxyWatch: watch,
    milestones: { markDone() {} },
    lookup: { systemAround: () => ({ planets: [] }) },
    names: { endingOf: () => undefined },
    client: { latest: frame },
    now: () => 0,
  } as unknown as SelectionControlDeps
  return { selector: new SelectionControl(deps), selection, watch }
}

describe('following the selection (LB-15)', () => {
  test('a body picked while a galaxy is followed keeps the follow, however many times it is asked for', () => {
    const { selector, selection, watch } = rig()
    watch.sel = { following: true }
    selector.selectStar(10)
    selector.setFollowing(true)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(false)
    expect(watch.sel).toBeNull()
    selector.setFollowing(true)
    expect(selection.following).toBe(true)
  })

  test('following agrees with whether the selection is a body, whichever way the follow came', () => {
    const { selector, selection } = rig()
    selector.selectStar(10)
    selector.setFollowing(true)
    expect(selection.followsBody).toBe(false)
    selector.chooseSelf()
    selector.setFollowing(true)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(true)
    selector.selectStar(11)
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(false)
    selector.setFollowing(true)
    expect(selection.followsBody).toBe(false)
    selector.setFollowing(false)
    expect(selection.following).toBe(false)
    expect(selection.followsBody).toBe(false)
  })

  test('the F key toggles a galaxy or a body, and a follow of a galaxy is set the same way', () => {
    const { selector, selection, watch } = rig()
    watch.sel = { following: false }
    selector.setFollowing(true)
    expect(watch.sel.following).toBe(true)
    selector.toggleFollow()
    expect(watch.sel.following).toBe(false)
    watch.sel = null
    selector.selectStar(10)
    selector.toggleFollow()
    expect(selection.following).toBe(true)
    selector.toggleFollow()
    expect(selection.following).toBe(false)
  })
})
