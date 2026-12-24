import { describe, expect, test } from 'bun:test'
import { STYLE_CSS } from './helpers/styleSheet'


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
  test('the notices stand at the right, away from the Codex at the left', () => {
    expect(STYLE_CSS).toMatch(/--col-codex:\s*var\(--s296\);/)
    expect(ruleOf('.codex-dock')).toMatch(/width:\s*var\(--col-codex\);/)
    expect(ruleOf('.notices')).toMatch(/right:\s*var\(--gutter\);/)
    expect(ruleOf('.notices')).not.toMatch(/left:/)
  })

  test('the panel is tall enough for five Saved rows before the list scrolls', () => {
    const height = ruleOf('.codex').match(/height:\s*min\(60dvh,\s*var\(--s(\d+)\)\);/)
    expect(height).not.toBeNull()
    const needed = SAVED_ROWS_BEFORE_SCROLL * SAVED_ROW_PX + (SAVED_ROWS_BEFORE_SCROLL - 1) * SAVED_GAP_PX + SAVED_LIST_MARGIN_PX + CODEX_CHROME_PX
    expect(Number(height![1])).toBeGreaterThanOrEqual(needed)
  })

  test('a compact title card sits under the paused pill when both show (LB-99)', () => {
    const pill = ruleOf('.speed-pill').match(/top:\s*calc\(var\(--gutter\) \+ var\(--tap\) \+ var\(--s(\d+)\)\);/)
    const lowered = STYLE_CSS.match(/#ui:has\(\.speed-pill:not\(\[hidden\]\)\) \.title-card\.title-card-compact \{\s*top:\s*calc\(var\(--gutter\) \+ var\(--tap\) \+ var\(--s(\d+)\)\);/)
    expect(pill).not.toBeNull()
    expect(lowered).not.toBeNull()
    const PILL_HEIGHT_PX = 27
    expect(Number(lowered![1])).toBeGreaterThanOrEqual(Number(pill![1]) + PILL_HEIGHT_PX)
  })
})
