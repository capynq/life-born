import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { STATE, STATION } from '../src/render/stations/stations.constants'
import { PlanetStrip } from '../src/ui/planetStrip'
import { StripWorks } from '../src/ui/stripWorks'
import { DARK_INKS, WORK_GLYPHS } from '../src/ui/stripWorks.constants'
import { colonyMarkOf, stationMarkOf, workRows, type SlotWorks } from '../src/ui/stripWorksRule'
import { TipLayer } from '../src/ui/tooltip'
import { StubElement, withStubDom } from './helpers/stubDom'

/* The station and the colony on a world's picture in the card's row (LB-143). */

const station = (grown: number, state: 0 | 1 | 2 = STATE.live as 0) => stationMarkOf({ grown, state, ferries: 0 }, 'the Kelani')

describe('the mark', () => {
  test('of a station tells small from large, and dark and broken from live', () => {
    expect(station(0.5).glyph).toBe('wings')
    expect(station(STATION.wheel + 0.5).glyph).toBe('wheel')
    expect(station(4.9)).toMatchObject({ dark: false, tip: 'Station city of the Kelani' })
    expect(station(4.9, STATE.dark as 1)).toMatchObject({ glyph: 'wheel', dark: true, tip: 'Station city of the Kelani · dark' })
    expect(station(4.9, STATE.broken as 2)).toMatchObject({ glyph: 'wreck', tip: 'Broken station · the Kelani are gone' })
  })

  test('of a colony tells lit from dark and ruined, and names nobody it does not know', () => {
    expect(colonyMarkOf({ ruined: false, lit: 1 }, 'the Kelani')).toEqual({ glyph: 'colony', dark: false, tip: 'Colony of the Kelani' })
    expect(colonyMarkOf({ ruined: false, lit: 0 }, '')).toEqual({ glyph: 'colony', dark: true, tip: 'Colony · dark' })
    expect(colonyMarkOf({ ruined: true, lit: 0 }, 'the Kelani').glyph).toBe('ruin')
  })

  test('is a full grid with a dark rim, and its lights go out', () => {
    for (const glyph of Object.keys(WORK_GLYPHS) as (keyof typeof WORK_GLYPHS)[]) {
      const lit = workRows({ glyph, dark: false })
      expect(new Set(lit.map((r) => r.length)).size).toBe(1)
      expect(lit).toHaveLength(WORK_GLYPHS[glyph].length + 2)
      expect(lit.join('')).toContain('k')
    }
    const dark = workRows({ glyph: 'colony', dark: true }).join('')
    expect(dark).not.toBe(workRows({ glyph: 'colony', dark: false }).join(''))
    expect(Object.keys(DARK_INKS).filter((ink) => !Object.values(DARK_INKS).includes(ink) && dark.includes(ink))).toEqual([])
  })
})

describe('on the row', () => {
  const g = globalThis as { window?: unknown }
  const held = g.window
  beforeAll(() => void (g.window = { innerWidth: 1280, innerHeight: 720 }))
  afterAll(() => void (g.window = held))

  const both: SlotWorks = { station: station(4.9), colony: colonyMarkOf({ ruined: false, lit: 1 }, 'the Kelani') }
  const system = (works: (SlotWorks | null)[]) => ({ planets: works.map((_, index) => ({ index })), works }) as never

  const stage = (run: (row: StripWorks, slots: StubElement[]) => void): void =>
    withStubDom((root) => {
      const slots = [new StubElement('button'), new StubElement('button')]
      const strip = { slotOf: (k: number) => slots[k] ?? null } as unknown as Pick<PlanetStrip, 'slotOf'>
      run(new StripWorks(new TipLayer(root as never), strip), slots)
    })
  const shown = (slot: StubElement): string[] => slot.find((n) => n.className.includes('strip-work') && n.hidden !== true).map((n) => n.className)

  test('sits on its own world, is told to a reader, and goes when it is gone', () => {
    stage((row, slots) => {
      row.show(system([null, both]))
      expect(shown(slots[0])).toEqual([])
      expect(shown(slots[1])).toEqual(['strip-work is-station', 'strip-work is-colony'])
      expect(slots[1].getAttribute('aria-description')).toBe('Station city of the Kelani. Colony of the Kelani')
      row.show(system([null, { ...both, colony: null }]))
      expect(shown(slots[1])).toEqual(['strip-work is-station'])
      row.show(undefined)
      expect(shown(slots[1])).toEqual([])
      expect(slots[1].getAttribute('aria-description')).toBeNull()
    })
  })

  test('is not painted again while nothing changes', () => {
    stage((row, slots) => {
      row.show(system([both]))
      const [node] = slots[0].find((n) => n.className.includes('is-station'))
      node.innerHTML = 'kept'
      row.show(system([{ station: { ...both.station! }, colony: both.colony }]))
      expect(node.innerHTML).toBe('kept')
      expect(slots[0].children).toHaveLength(2)
    })
  })

  test('is in the tip a world shows to the keyboard', () => {
    withStubDom((root) => {
      const said: string[] = []
      const strip = new PlanetStrip(new TipLayer(root as never), () => {})
      const inner = strip as unknown as { createSlot(index: number): { button: StubElement } }
      Object.assign(strip, { planets: [{ index: 0, name: 'Veru b' }, { index: 1, name: 'Veru c' }], tips: ['Veru b', 'Veru c'], works: [both, null], tooltip: { show: (text: string) => said.push(text), hide: () => {} } })
      for (const k of [0, 1]) {
        const { button } = inner.createSlot(k)
        button.fire('focus')
        button.matches = () => true
        button.fire('focus')
      }
      expect(said).toEqual(['Veru b\nStation city of the Kelani\nColony of the Kelani', 'Veru c'])
    })
  })

  test('keeps the world\'s own tip away and lets the click through', () => {
    stage((row, slots) => {
      row.show(system([both]))
      const [node] = slots[0].find((n) => n.className.includes('is-station'))
      let stopped = 0
      const event = { stopPropagation: () => stopped++, clientX: 5, clientY: 5 }
      node.fire('pointerenter', event)
      node.fire('pointermove', event)
      expect(stopped).toBe(2)
      node.fire('click', event)
      expect(stopped).toBe(2)
    })
  })
})
