import { describe, expect, test } from 'bun:test'
import {
  CONTROLS,
  CONTROL_GROUPS,
  COSMOS_CONTROLS,
  HELP_GROUP_TITLES,
  HELP_GROUPS_KEY,
  LEGEND,
  defaultHelpGroupState,
  helpGroupIds,
  helpGroupView,
  nextFocusIndex,
  readHelpGroupState,
  toggleHelpGroup,
  viewerStorage,
  writeHelpGroupState,
} from '../src/ui/help'

function memoryStorage(seed: Record<string, string> = {}): Storage {
  const store = new Map(Object.entries(seed))
  return {
    get length() {
      return store.size
    },
    key: (index: number) => [...store.keys()][index] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value))
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
  }
}

function brokenStorage(): Storage {
  const fail = (): never => {
    throw new Error('storage blocked')
  }
  return { ...memoryStorage(), getItem: fail, setItem: fail } as unknown as Storage
}

describe('legend swatches', () => {
  test('Distant sky is dim and dashed', () => {
    const sky = LEGEND.find((entry) => entry.name === 'Distant sky')
    expect(sky?.dim).toBe(true)
    expect(sky?.dashed).toBe(true)
  })

  test('only Distant sky is dashed', () => {
    expect(LEGEND.filter((entry) => entry.dashed).map((entry) => entry.name)).toEqual(['Distant sky'])
  })

  test('Lost world stays dim without a dashed swatch', () => {
    const lost = LEGEND.find((entry) => entry.name === 'Lost world')
    expect(lost?.dim).toBe(true)
    expect(lost?.dashed).toBeUndefined()
  })
})

describe('nextFocusIndex', () => {
  test('forward wraps from the last stop to the first', () => {
    expect(nextFocusIndex(2, 0, false)).toBe(1)
    expect(nextFocusIndex(2, 1, false)).toBe(0)
  })

  test('backward wraps from the first stop to the last', () => {
    expect(nextFocusIndex(2, 0, true)).toBe(1)
    expect(nextFocusIndex(2, 1, true)).toBe(0)
  })

  test('focus outside the dialog lands on the first stop, or the last when going backward', () => {
    expect(nextFocusIndex(3, -1, false)).toBe(0)
    expect(nextFocusIndex(3, -1, true)).toBe(2)
  })

  test('an empty dialog has nowhere to go', () => {
    expect(nextFocusIndex(0, -1, false)).toBe(-1)
  })
})

describe('help groups', () => {
  test('controls split into five task groups, then legend; cosmos goes between them when on', () => {
    expect(helpGroupIds(false)).toEqual(['move', 'select', 'time', 'planets', 'view', 'legend'])
    expect(helpGroupIds(true)).toEqual(['move', 'select', 'time', 'planets', 'view', 'cosmos', 'legend'])
  })

  test('every group has a header title', () => {
    for (const id of helpGroupIds(true)) {
      expect(HELP_GROUP_TITLES[id].length).toBeGreaterThan(0)
    }
    expect(HELP_GROUP_TITLES.select).toBe('SELECTING & FOLLOWING')
  })

  test('the control groups hold every control row exactly once, in order', () => {
    const flat = CONTROL_GROUPS.flatMap((group) => group.entries)
    expect(flat).toEqual([...CONTROLS])
    expect(new Set(flat).size).toBe(flat.length)
    expect(CONTROL_GROUPS.every((group) => group.entries.length > 0)).toBe(true)
  })

  test('more than three groups start with only the first open', () => {
    const state = defaultHelpGroupState(helpGroupIds(true))
    expect(Object.values(state)[0]).toBe(true)
    expect(Object.values(state).slice(1).every((open) => open === false)).toBe(true)
  })

  test('three groups or fewer start fully open', () => {
    expect(defaultHelpGroupState(['cosmos', 'legend'])).toEqual({ cosmos: true, legend: true })
  })

  test('with more than three groups only the first starts open', () => {
    expect(defaultHelpGroupState(['a', 'b', 'c', 'd'])).toEqual({ a: true, b: false, c: false, d: false })
  })

  test('the header reports open and closed state with a chevron and hides the body when closed', () => {
    expect(helpGroupView(true)).toEqual({ expanded: 'true', chevron: '▾', hidden: false })
    expect(helpGroupView(false)).toEqual({ expanded: 'false', chevron: '▸', hidden: true })
  })

  test('toggling flips one group and leaves the others alone', () => {
    const start = { controls: true, legend: true }
    const collapsed = toggleHelpGroup(start, 'legend')
    expect(collapsed).toEqual({ controls: true, legend: false })
    expect(toggleHelpGroup(collapsed, 'legend')).toEqual({ controls: true, legend: true })
    expect(start).toEqual({ controls: true, legend: true })
  })

  test('open groups are saved and read back from storage', () => {
    const storage = memoryStorage()
    writeHelpGroupState(storage, { controls: false, cosmos: true, legend: true })
    expect(storage.getItem(HELP_GROUPS_KEY)).not.toBeNull()
    expect(readHelpGroupState(storage, ['controls', 'cosmos', 'legend'])).toEqual({
      controls: false,
      cosmos: true,
      legend: true,
    })
  })

  test('saved state for a group that no longer exists is ignored, and missing groups use defaults', () => {
    const storage = memoryStorage({ [HELP_GROUPS_KEY]: JSON.stringify({ gone: true, legend: false }) })
    expect(readHelpGroupState(storage, ['controls', 'legend'])).toEqual({ controls: true, legend: false })
  })

  test('corrupt or non-object saved state falls back to defaults', () => {
    expect(readHelpGroupState(memoryStorage({ [HELP_GROUPS_KEY]: '{not json' }), ['controls'])).toEqual({ controls: true })
    expect(readHelpGroupState(memoryStorage({ [HELP_GROUPS_KEY]: '42' }), ['controls'])).toEqual({ controls: true })
  })

  test('storage that throws on read or write still gives the default layout', () => {
    const ids = ['controls', 'legend']
    expect(readHelpGroupState(brokenStorage(), ids)).toEqual({ controls: true, legend: true })
    expect(() => writeHelpGroupState(brokenStorage(), { controls: false, legend: true })).not.toThrow()
  })

  test('no storage at all (null) works', () => {
    expect(readHelpGroupState(null, ['controls', 'legend'])).toEqual({ controls: true, legend: true })
    expect(() => writeHelpGroupState(null, { controls: true, legend: true })).not.toThrow()
  })

  test('viewer storage is null where localStorage is absent', () => {
    expect(viewerStorage()).toBeNull()
  })

  test('every help entry is still defined', () => {
    expect(CONTROLS).toHaveLength(35)
    expect(COSMOS_CONTROLS).toHaveLength(3)
    expect(LEGEND).toHaveLength(29)
    expect(CONTROL_GROUPS.map((group) => group.entries.length)).toEqual([4, 8, 4, 6, 13])
  })
})
