import { PICTURE_BOTTOM, STOP_ROW, STRIP_H } from '../src/ui/clockStrip.constants'
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { BANDS, SPEED_LADDER } from '../src/speedLadder'
import { ASK_RATE, ClockDock, type ClockState } from '../src/ui/clockDock'
import { rateLabel } from '../src/ui/rateLabel'
import type { TipLayer } from '../src/ui/tooltip'

/* LB-128: the dock's clock keeps one size in every state. The suite has no DOM library, so a small stub document stands in: it checks that every state only rewrites text, classes, data and positions, never adds, removes or hides a part, and that the readout is always the rate the clock runs at. The style sheet check below pins the sizes. */

class StubClassList {
  readonly set = new Set<string>()
  add(...names: string[]): void {
    for (const name of names) this.set.add(name)
  }
  remove(name: string): void {
    this.set.delete(name)
  }
  toggle(name: string, on?: boolean): boolean {
    const want = on ?? !this.set.has(name)
    if (want) this.set.add(name)
    else this.set.delete(name)
    return want
  }
  contains(name: string): boolean {
    return this.set.has(name)
  }
}

class StubEl {
  readonly children: StubEl[] = []
  readonly classList = new StubClassList()
  readonly dataset: Record<string, string | undefined> = {}
  readonly attrs = new Map<string, string>()
  readonly props = new Map<string, string>()
  readonly style = { left: '', setProperty: (k: string, v: string): void => void this.props.set(k, v) }
  hidden = false
  disabled = false
  textContent = ''
  innerHTML = ''
  value = ''
  type = ''
  min = ''
  max = ''
  step = ''
  tabIndex = 0
  constructor(readonly tag: string) {}
  set className(value: string) {
    this.classList.set.clear()
    this.classList.add(...value.split(' ').filter((v) => v !== ''))
  }
  get className(): string {
    return [...this.classList.set].join(' ')
  }
  append(...nodes: StubEl[]): void {
    this.children.push(...nodes)
  }
  addEventListener(): void {}
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v)
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k)
  }
  matches(): boolean {
    return false
  }
}

function walk(el: StubEl, out: StubEl[] = []): StubEl[] {
  out.push(el)
  for (const child of el.children) walk(child, out)
  return out
}

const tips = { owns: () => false, hide: () => undefined } as unknown as TipLayer
let held: unknown

beforeAll(() => {
  const g = globalThis as { document?: unknown }
  held = g.document
  g.document = { createElement: (tag: string) => new StubEl(tag) }
})

afterAll(() => {
  ;(globalThis as { document?: unknown }).document = held
})

const BASE: ClockState = { pick: 1, rate: 1, effective: 1, lagging: false, paused: false, ended: false, ask: false, hold: null, theirPace: null }

function shape(dock: ClockDock): string {
  return [dock.label, dock.track, dock.mark]
    .flatMap((root) => walk(root as unknown as StubEl))
    .map((el) => `${el.tag}.${[...el.classList.set].filter((c) => !c.startsWith('is-') && c !== 'speed-theirs').join('.')}`)
    .join(' ')
}

describe('the clock keeps one shape in every state', () => {
  test('at every stop, lagging or not, held, asked, watched, paused or ended, only text, classes and positions change', () => {
    const dock = new ClockDock(tips, { setRate: () => undefined, theirPace: () => undefined, release: () => undefined })
    const first = shape(dock)
    const mark = dock.mark as unknown as StubEl
    for (const pick of SPEED_LADDER) {
      const states: ClockState[] = [
        { ...BASE, pick, rate: pick },
        { ...BASE, pick, rate: pick, lagging: true, effective: pick / 5 },
        { ...BASE, pick, rate: pick, paused: true },
        { ...BASE, pick, rate: pick, ended: true },
        { ...BASE, pick, rate: pick, ask: true },
        { ...BASE, pick, rate: Math.min(pick, SPEED_LADDER[8]), hold: { rate: SPEED_LADDER[8], who: 'The Nynolan', age: 'farming age' } },
        { ...BASE, pick, rate: pick, theirPace: { on: true }, lagging: true, effective: pick / 5 },
        { ...BASE, pick, rate: pick, theirPace: { on: false } },
      ]
      for (const s of states) {
        dock.update(s)
        expect(shape(dock)).toBe(first)
        expect(mark.hidden).toBe(false)
        for (const el of walk(dock.track as unknown as StubEl)) {
          expect(el.hidden).toBe(false)
        }
        const live = !s.paused && !s.ended
        const shown = live && s.ask && pick > ASK_RATE ? ASK_RATE : live && s.hold !== null && s.hold.rate < pick ? s.hold.rate : pick
        expect((dock.label as unknown as StubEl).textContent).toBe(rateLabel(shown))
      }
    }
  })

  test('lag never reaches the readout: it is the mark, with its words in the tooltip', () => {
    const dock = new ClockDock(tips, { setRate: () => undefined, theirPace: () => undefined, release: () => undefined })
    dock.update({ ...BASE, pick: 64, rate: 64, lagging: true, effective: 11 })
    expect((dock.label as unknown as StubEl).textContent).toBe('1 sec = 180 Myr')
    expect(dock.mark.dataset.mark).toBe('lag')
    expect(dock.mark.dataset.tip).toBe('Your machine holds about 31 Myr a second, slower than 180 Myr')
  })

  test('a hold shows the held rate in the readout, keeps the thumb on the pick and names who it is for', () => {
    const dock = new ClockDock(tips, { setRate: () => undefined, theirPace: () => undefined, release: () => undefined })
    dock.update({ ...BASE, pick: 1, rate: SPEED_LADDER[8], hold: { rate: SPEED_LADDER[8], who: 'The Nynolan', age: 'farming age' } })
    expect((dock.label as unknown as StubEl).textContent).toBe('1 sec = 100 yr')
    expect(dock.mark.dataset.mark).toBe('hold')
    expect(dock.mark.dataset.tip).toBe('Held for the Nynolan: their farming age would pass in a blink at 1 sec = 2.8 Myr. Click to let go, or [ and ] to pick your own')
    const slider = walk(dock.track as unknown as StubEl).find((el) => el.classList.contains('speed-slider'))
    expect(slider?.value).toBe(String(SPEED_LADDER.indexOf(1)))
    expect(dock.strip.look.held).toBe(8 / (SPEED_LADDER.length - 1))
    expect(BANDS[dock.strip.look.band].id).toBe('peoples')
    expect(dock.strip.look.pick).toBe(SPEED_LADDER.indexOf(1))
  })

  test('a pick shows at once, before the next tick', () => {
    const dock = new ClockDock(tips, { setRate: () => undefined, theirPace: () => undefined, release: () => undefined })
    dock.update(BASE)
    dock.quick(64, 64)
    expect((dock.label as unknown as StubEl).textContent).toBe('1 sec = 180 Myr')
    const slider = walk(dock.track as unknown as StubEl).find((el) => el.classList.contains('speed-slider'))
    expect(slider?.value).toBe(String(SPEED_LADDER.length - 1))
  })

  test('the track names every band once, in order', () => {
    const dock = new ClockDock(tips, { setRate: () => undefined, theirPace: () => undefined, release: () => undefined })
    const names = walk(dock.track as unknown as StubEl).filter((el) => el.classList.contains('speed-name')).map((el) => el.textContent)
    expect(names).toEqual(BANDS.map((band) => band.name))
  })
})

describe('the clock sizes in the style sheet', () => {
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8').replace(new RegExp('/\\*[\\s\\S]*?\\*/', 'g'), '')
  const rulesFor = (pattern: RegExp): string[] => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => pattern.test(m[1])).map((m) => `${m[1].trim()} { ${m[2].trim()} }`)

  test('the readout and the track have one fixed width each, and the mark is a plain button', () => {
    const label = rulesFor(/^\s*\.controls \.speed\s*$/)
    expect(label.length).toBe(1)
    expect(label[0]).toContain('width: var(--s112)')
    expect(label[0]).toContain('overflow: hidden')
    const track = rulesFor(/^\s*\.speed-track\s*$/)
    expect(track.length).toBe(1)
    expect(track[0]).toContain('width: calc(var(--unit) * 112)')
    expect(css).not.toMatch(/\.speed-theirs\s*\{[^}]*width/)
  })

  test('the dock never sits under an open card: beside it while it fits there, the track shrinking first down to a floor, else across the bottom with the card stopping above it', () => {
    const track = rulesFor(/^\s*\.speed-track\s*$/)[0]
    expect(track).toContain('flex: 0 1 auto')
    expect(track).toContain('min-width: calc(var(--unit) * 56)')
    const beside = rulesFor(/^\s*#ui:has\(> \.card\) \.controls\s*$/)
    expect(beside.length).toBe(1)
    expect(beside[0]).toContain('--dock-r: clamp(0px, var(--dock-beside), calc(var(--gutter) + var(--col) + var(--s16)))')
    const card = rulesFor(/^\s*#ui:has\(> \.controls\) > \.card\s*$/)
    expect(card.length).toBe(1)
    expect(card[0]).toContain('clamp(0px, -1 * var(--dock-beside), var(--dock) - var(--gutter))')
    expect(rulesFor(/^\s*\.controls\s*$/)[0]).toContain('max-width: calc(100% - max(var(--dock-l), var(--s10)) - max(var(--dock-r), var(--s10)))')
  })

  test('the band buttons stop above the row of stops, which is the slider\'s', () => {
    const names = rulesFor(/^\s*\.speed-names\s*$/)
    expect(names.length).toBe(1)
    expect(names[0]).toContain(`bottom: calc(var(--unit) * ${STRIP_H - 1 - PICTURE_BOTTOM})`)
    expect(STOP_ROW).toBeGreaterThan(PICTURE_BOTTOM)
    expect(rulesFor(/^\s*\.speed-name:focus-visible\s*$/)[0]).toContain('outline: var(--s1) solid')
  })

  test('no state rule of the readout, the track or the mark sets a size, a padding, a font or display', () => {
    const states = rulesFor(/(\.speed(\.|\[)|\.speed-track\.|\.speed-mark(\[|:|\.)|\.lagging|is-their-pace|\.speed-theirs)/)
    expect(states.length).toBeGreaterThan(3)
    for (const rule of states) {
      expect(rule).not.toMatch(/(^|[\s{;])(width|min-width|max-width|padding|font-size|display|margin)\s*:/)
    }
  })
})
