import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { STYLE_CSS } from './helpers/styleSheet'
import { actionForKey, ACTION_LABELS, escapeStep } from '../src/ui/actions'
import { FLOATING_IDS, FloatingPanels, type FloatingPanel } from '../src/ui/panels'
import { galaxyRows } from '../src/ui/galaxyList'
import { isOffScreen } from '../src/app/galaxyFinder'
import type { Galaxy } from '../src/galaxies/tracker'

const TOASTS_TS = readFileSync(new URL('../src/ui/toasts.ts', import.meta.url), 'utf8')

function galaxy(uid: number, stars: number, morph = 'DISC', established = true): Galaxy {
  return { uid, name: `Galaxy ${uid}`, stars, count: stars, morph, established } as unknown as Galaxy
}

function panel(): FloatingPanel {
  let open = false
  return {
    get isOpen() {
      return open
    },
    toggle: () => {
      open = !open
      return open
    },
    close: () => {
      open = false
    },
  }
}

describe('galaxy finder rows', () => {
  test('only established galaxies, sorted by star count, the one in view marked', () => {
    const rows = galaxyRows([galaxy(1, 40), galaxy(2, 90, 'ELLIPTICAL'), galaxy(3, 500, 'SPIRAL', false), galaxy(4, 40, 'DISC')], 4)
    expect(rows.map((r) => r.uid)).toEqual([2, 1, 4])
    expect(rows[0]).toMatchObject({ name: 'Galaxy 2', type: 'Elliptical', stars: 90, here: false })
    expect(rows[2].here).toBe(true)
    expect(rows[0].here).toBe(false)
  })

  test('with nothing selected the marked row is only the nearest one, and says so', () => {
    const rows = galaxyRows([galaxy(1, 40), galaxy(2, 90)], 1, true)
    expect(rows.find((r) => r.uid === 1)).toMatchObject({ here: false, nearest: true })
    expect(rows.find((r) => r.uid === 2)).toMatchObject({ here: false, nearest: false })
    expect(galaxyRows([galaxy(1, 40)], 1)[0]).toMatchObject({ here: true, nearest: false })
  })

  test('the input array is not reordered', () => {
    const input = [galaxy(1, 5), galaxy(2, 50)]
    galaxyRows(input, null)
    expect(input.map((g) => g.uid)).toEqual([1, 2])
  })
})

describe('galaxy finder geometry', () => {
  test('off-screen is strictly outside the view', () => {
    expect(isOffScreen(10, 10, 300, 200)).toBe(false)
    expect(isOffScreen(-1, 10, 300, 200)).toBe(true)
    expect(isOffScreen(10, 201, 300, 200)).toBe(true)
  })
})

describe('galaxy finder keys and panels', () => {
  test('G opens the finder and the key was free', () => {
    expect(actionForKey('g')).toBe('galaxies')
    expect(actionForKey('G')).toBe('galaxies')
    expect(ACTION_LABELS.galaxies.hotkey).toBe('G')
  })

  test('Esc closes the finder before the close-up and the selection', () => {
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true, galaxiesOpen: true })).toBe('closeGalaxies')
    expect(escapeStep({ helpOpen: false, logOpen: false, following: true, galaxiesOpen: false })).toBe('stopFollowing')
  })

  test('the finder is one floating panel: opening it closes the others', () => {
    expect(FLOATING_IDS).toContain('galaxies')
    const panels = { help: panel(), codex: panel(), log: panel(), settings: panel(), galaxies: Object.assign(panel(), { folded: false }) }
    const floating = new FloatingPanels(panels, () => {})
    floating.toggle('help')
    expect(floating.anyOpen).toBe(true)
    floating.toggle('galaxies')
    expect(panels.help.isOpen).toBe(false)
    expect(panels.galaxies.isOpen).toBe(true)
    expect(floating.anyOpen).toBe(true)
    panels.galaxies.folded = true
    expect(floating.anyOpen).toBe(false)
    panels.galaxies.folded = false
    floating.close('galaxies')
    expect(floating.anyOpen).toBe(false)
  })

  test('a toast with a click handler can take the pointer; the toast layer itself cannot', () => {
    const toasts = STYLE_CSS.match(/\n\.toasts \{[^}]*\}/)?.[0] ?? ''
    expect(toasts).toMatch(/pointer-events:\s*none;/)
    const action = STYLE_CSS.match(/\.toast\.is-action \{([^}]*)\}/)
    expect(action).not.toBeNull()
    expect(action![1]).toMatch(/pointer-events:\s*auto;/)
    expect(TOASTS_TS).toContain("classList.add('is-action')")
    expect(TOASTS_TS).toContain("iconSvg('next')")
  })
})
