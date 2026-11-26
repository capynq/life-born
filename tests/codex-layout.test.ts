import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

const STYLE_CSS = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8')

const SAVED_ROW_PX = 45
const SAVED_GAP_PX = 6
const SAVED_LIST_MARGIN_PX = 8
const CODEX_CHROME_PX = 54
const SAVED_ROWS_BEFORE_SCROLL = 5

function ruleOf(selector: string): string {
  const escaped = selector.replace(/[.]/g, '\\.')
  return STYLE_CSS.match(new RegExp(`\\n${escaped} \\{([^}]*)\\}`))?.[1] ?? ''
}

describe('codex layout', () => {
  test('the dock and the toast column share one codex width token, so a toast never starts under the open panel', () => {
    expect(STYLE_CSS).toMatch(/--col-codex:\s*calc\(296px \* var\(--ui-scale\)\);/)
    expect(ruleOf('.codex-dock')).toMatch(/width:\s*var\(--col-codex\);/)
    expect(ruleOf('.toasts')).toMatch(/left:\s*calc\(var\(--col-codex\) \+ 2 \* var\(--gutter\)\);/)
  })

  test('the panel is tall enough for five Saved rows before the list scrolls', () => {
    const height = ruleOf('.codex').match(/height:\s*min\(60dvh,\s*calc\((\d+)px \* var\(--ui-scale\)\)\);/)
    expect(height).not.toBeNull()
    const needed = SAVED_ROWS_BEFORE_SCROLL * SAVED_ROW_PX + (SAVED_ROWS_BEFORE_SCROLL - 1) * SAVED_GAP_PX + SAVED_LIST_MARGIN_PX + CODEX_CHROME_PX
    expect(Number(height![1])).toBeGreaterThanOrEqual(needed)
  })

  test('the centred hint stays clear of the open Codex on both sides (LB-99)', () => {
    const hint = ruleOf('.hint')
    expect(hint).toMatch(/box-sizing:\s*border-box;/)
    expect(hint).toMatch(/max-width:\s*calc\(100vw - 2 \* \(max\(var\(--col\), var\(--col-codex\)\) \+ var\(--gutter\) \+ var\(--gap\)\)\);/)
  })

  test('a compact title card sits under the PAUSED pill when both show (LB-99)', () => {
    const pill = ruleOf('.speed-pill').match(/top:\s*calc\(var\(--gutter\) \+ var\(--tap\) \+ (\d+)px \* var\(--ui-scale\)\);/)
    const lowered = STYLE_CSS.match(/#ui:has\(\.speed-pill:not\(\[hidden\]\)\) \.title-card\.title-card-compact \{\s*top:\s*calc\(var\(--gutter\) \+ var\(--tap\) \+ (\d+)px \* var\(--ui-scale\)\);/)
    expect(pill).not.toBeNull()
    expect(lowered).not.toBeNull()
    const PILL_HEIGHT_PX = 27
    expect(Number(lowered![1])).toBeGreaterThanOrEqual(Number(pill![1]) + PILL_HEIGHT_PX)
  })
})
