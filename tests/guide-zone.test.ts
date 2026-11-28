import { describe, expect, test } from 'bun:test'
import { GUIDE_PANEL, GUIDE_ZONE, guideShown, inGuide } from '../src/ui/guideZone'

/* LB-130 smoke: a guide popover over Settings or the look-back window stepped with the mouse closed both, as a press in the guide counted as a click outside the window; and the look-back window's own keys swallowed Esc while a guide was open over it. The suite has no DOM library: stub nodes answer closest() and querySelector() by selector. */

const node = (inside: boolean): { closest(s: string): unknown } => ({ closest: (s: string) => (inside && s === GUIDE_ZONE ? {} : null) })

describe('the guide popover zone', () => {
  test('a press inside a guide or on a [?] is in the guide zone; one in a window, on a bare node or on nothing is not', () => {
    expect(GUIDE_ZONE.split(', ')).toEqual([GUIDE_PANEL, '.guide-btn'])
    expect(inGuide(node(true))).toBe(true)
    expect(inGuide(node(false))).toBe(false)
    expect(inGuide({})).toBe(false)
    expect(inGuide(null)).toBe(false)
  })

  test('a guide is shown while its panel is in the page', () => {
    expect(guideShown({ querySelector: (s: string) => (s === GUIDE_PANEL ? ({} as Element) : null) })).toBe(true)
    expect(guideShown({ querySelector: () => null })).toBe(false)
    expect(guideShown(null)).toBe(false)
  })

  test('Settings and the look-back window ask the zone before closing, and the look-back lets keys through while a guide is open', async () => {
    const settings = await Bun.file(new URL('../src/ui/settingsPanel.ts', import.meta.url)).text()
    const look = await Bun.file(new URL('../src/ui/lookBackPanel.ts', import.meta.url)).text()
    expect(settings).toMatch(/onPointer = \(event: PointerEvent\): void => \{\s+const target[^\n]*\n\s+if \(inGuide\(event\.target\)/)
    expect(look).toMatch(/onPointer = \(event: PointerEvent\): void => \{\s+const target[^\n]*\n\s+if \(inGuide\(target\)/)
    expect(look).toMatch(/onKey = \(event: KeyboardEvent\): void => \{\s+if \([^\n]*\|\| \(guideShown\(\) && \(event\.key === 'Escape' \|\| inGuide\(document\.activeElement\)\)\)\)/)
  })
})
