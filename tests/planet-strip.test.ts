import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { cardLines, planetLetter } from '../src/ui/describe'
import {
  habitableMark,
  slotCount,
  slotStyleFor,
  slotTooltip,
  STRIP_MAX_SLOTS,
  UpgradeSchedule,
isPickable,
  refreshPaint,
  PlanetStrip,
} from '../src/ui/planetStrip'

describe('slot count and wrapping', () => {
  test('one slot per planet, capped at eight', () => {
    expect(slotCount(0)).toBe(0)
    expect(slotCount(3)).toBe(3)
    expect(slotCount(8)).toBe(STRIP_MAX_SLOTS)
    expect(slotCount(11)).toBe(STRIP_MAX_SLOTS)
  })
})

describe('habitable mark', () => {
  test('ocean and temperate worlds in the zone are the strong mark', () => {
    expect(habitableMark({ inHabitableZone: true, cls: 'ocean' })).toBe('habitable')
    expect(habitableMark({ inHabitableZone: true, cls: 'temperate' })).toBe('habitable')
  })

  test('other planets in the zone get the dim mark', () => {
    expect(habitableMark({ inHabitableZone: true, cls: 'lava' })).toBe('zone')
    expect(habitableMark({ inHabitableZone: true, cls: 'barren' })).toBe('zone')
  })

  test('planets outside the zone get no mark, even when ocean', () => {
    expect(habitableMark({ inHabitableZone: false, cls: 'ocean' })).toBe('none')
    expect(habitableMark({ inHabitableZone: false, cls: 'frozen' })).toBe('none')
  })

  test('lost or engulfed planets get no mark', () => {
    expect(habitableMark({ inHabitableZone: true, cls: 'temperate' }, 'lost')).toBe('none')
    expect(habitableMark({ inHabitableZone: true, cls: 'ocean' }, 'engulfed')).toBe('none')
  })
})

describe('status render paths', () => {
  test('present slots draw a solid disc with no cross or note', () => {
    expect(slotStyleFor('present')).toEqual({ filled: true, cross: false, note: '' })
  })

  test('lost slots draw a dim outline with a cross and the lost note', () => {
    expect(slotStyleFor('lost')).toEqual({ filled: false, cross: true, note: 'lost' })
  })

  test('engulfed slots draw a dim outline with a cross and the engulfed note', () => {
    expect(slotStyleFor('engulfed')).toEqual({ filled: false, cross: true, note: 'swallowed by its star' })
  })

  test('tooltip reads planet name, class, temperature and status note', () => {
    const state = { cls: 'ocean' as const, tempK: 281.4 }
    expect(slotTooltip('LB-9193 c', state)).toBe('LB-9193 c · ocean world · 281 K')
    expect(slotTooltip('LB-9193 c', state, 'lost')).toBe('LB-9193 c · ocean world · 281 K · lost')
    expect(slotTooltip('LB-9193 b', state, 'engulfed')).toBe('LB-9193 b · ocean world · 281 K · swallowed by its star')
  })
})

describe('progressive upgrade schedule', () => {
  test('upgrades one slot per step, in order, then stops', () => {
    const schedule = new UpgradeSchedule()
    schedule.markAll(3)
    const seen: number[] = []
    const upgrade = (index: number): void => {
      seen.push(index)
    }
    expect(schedule.step(upgrade)).toBe(true)
    expect(seen).toEqual([0])
    expect(schedule.step(upgrade)).toBe(true)
    expect(schedule.step(upgrade)).toBe(false)
    expect(seen).toEqual([0, 1, 2])
    expect(schedule.remaining).toBe(0)
    expect(schedule.step(upgrade)).toBe(false)
    expect(seen).toEqual([0, 1, 2])
  })

  test('clearing on a selection change drops pending work, then a fresh mark restarts it', () => {
    const schedule = new UpgradeSchedule()
    schedule.markAll(4)
    schedule.step(() => undefined)
    schedule.clear()
    expect(schedule.remaining).toBe(0)
    const seen: number[] = []
    schedule.markAll(2)
    schedule.step((index) => {
      seen.push(index)
    })
    schedule.step((index) => {
      seen.push(index)
    })
    expect(seen).toEqual([0, 1])
  })

  test('a single marked slot is upgraded once', () => {
    const schedule = new UpgradeSchedule()
    schedule.mark(5)
    const seen: number[] = []
    expect(schedule.step((index) => seen.push(index))).toBe(false)
    expect(seen).toEqual([5])
  })
})

describe('designation in the star card', () => {
  test('star card title is the star name, with the LB tag beside it, and the kind line names the kind', () => {
    const lines = cardLines(Kind.Star, 14.2, 0, 0, 0, { name: 'Vela', tag: 'LB-9193', generated: 'Vela', editable: true })
    expect(lines.title).toBe('Vela')
    expect(lines.naming).toMatchObject({ tag: 'LB-9193', editable: true })
    expect(lines.kind).toBe('Sun-like star')
    expect(lines.stage).toBe('Stage main sequence')
  })

  test('star card without a designation keeps the kind title', () => {
    const lines = cardLines(Kind.Star, 14.23)
    expect(lines.title).toBe('Star')
    expect(lines.mass).toBe('Mass 1.2 Sun')
    expect(lines.kind).toBeUndefined()
  })

  test('planet letters run in orbit order from b', () => {
    expect(planetLetter(0)).toBe('b')
    expect(planetLetter(1)).toBe('c')
    expect(planetLetter(7)).toBe('i')
  })

  test('non-star bodies keep the kind title', () => {
    const lines = cardLines(Kind.Comet, 1)
    expect(lines.title).toBe('Comet')
    expect(lines.kind).toBeUndefined()
  })
})

describe('only present planets can be picked from the strip', () => {
  test('lost, stripped and engulfed slots are not pickable', () => {
    expect(isPickable('present')).toBe(true)
    expect(isPickable('lost')).toBe(false)
    expect(isPickable('engulfed')).toBe(false)
    expect(isPickable('stripped')).toBe(false)
    expect(isPickable('supernova')).toBe(false)
    expect(isPickable('blackHole')).toBe(false)
  })
})

describe('portrait repaint on a temperature step', () => {
  test('a bucket-only change re-renders the globe in place and never paints the flat disc', () => {
    expect(refreshPaint(true, true, 'present')).toBe('globe')
  })

  test('the same planet with a class, wet or status change keeps the old globe until the new one is painted', () => {
    expect(refreshPaint(false, true, 'present')).toBe('globe')
  })

  test('a new planet, for example after a new star is selected, paints the flat disc placeholder', () => {
    expect(refreshPaint(false, false, 'present')).toBe('disc')
    expect(refreshPaint(true, false, 'present')).toBe('disc')
  })

  test('a change to a lost or forming slot still paints the flat disc once', () => {
    expect(refreshPaint(false, true, 'lost')).toBe('disc')
    expect(refreshPaint(false, true, 'forming')).toBe('disc')
  })

  test('a bucket-only change on a lost or forming slot paints nothing', () => {
    expect(refreshPaint(true, true, 'lost')).toBe('none')
    expect(refreshPaint(true, true, 'forming')).toBe('none')
  })
})

describe('hiding the strip clears its history line', () => {
  test('a system with no planets hides the history text that moved into the More box', () => {
    const made: { className: string; hidden: boolean; textContent: string }[] = []
    const stub = { createElement: () => ({ className: '', hidden: false, textContent: '', append: () => undefined }) }
    const real = (globalThis as { document?: unknown }).document
    ;(globalThis as { document?: unknown }).document = {
      createElement: () => {
        const node = stub.createElement()
        made.push(node)
        return node
      },
    }
    try {
      const strip = new PlanetStrip({ hide: () => undefined } as never, () => undefined)
      strip.history.hidden = false
      strip.history.textContent = 'an old system'
      strip.setSystem({ planets: [], key: 1, starSeed: 1, states: [] } as never)
      expect(strip.history.hidden).toBe(true)
      expect(strip.history.textContent).toBe('')
    } finally {
      ;(globalThis as { document?: unknown }).document = real
    }
  })
})

describe('the world a people is pointed out on', () => {
  test('is one whose colony can be seen, not one below a deck of cloud', () => {
    const strip = Object.assign(Object.create(PlanetStrip.prototype), { node: { hidden: false }, count: 3, slots: [0, 1, 2].map((button) => ({ button })) })
    const colony = { grown: 1, lit: 1, hue: 3, ruined: false }
    const at = (classes: readonly string[], colonies: readonly unknown[], civs: readonly unknown[] = []): unknown => {
      Object.assign(strip, { planets: classes, states: classes.map((cls) => ({ cls })), colonies, civs })
      return strip.peopledSlot()
    }
    expect(at(['barren', 'greenhouse', 'frozen'], [null, colony, colony])).toBe(2)
    expect(at(['barren', 'sub-neptune', 'frozen'], [null, colony, null])).toBeNull()
    expect(at(['barren', 'desert', 'frozen'], [null, colony, null])).toBe(1)
    expect(at(['barren', 'desert', 'frozen'], [{ ...colony, ruined: true }, null, null])).toBeNull()
    expect(at(['temperate', 'desert', 'frozen'], [null, colony, null], [{ stage: 5 }])).toBe(0)
  })
})
