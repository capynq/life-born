import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { actionForKey, ACTION_LABELS, escapeStep } from '../src/ui/actions'
import { FLOATING_IDS, FloatingPanels, type FloatingPanel } from '../src/ui/panels'
import { galaxyRows } from '../src/ui/galaxyList'
import { EDGE_INSET_ART, edgePoint, isOffScreen, type EdgeSlot } from '../src/app/galaxyEdges'
import type { Galaxy } from '../src/galaxies/tracker'
import { freeOnEdge, overlapsAny, EDGE_STEP_CSS } from '../src/ui/edgeSlide'

const STYLE_CSS = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8')
const TOASTS_TS = readFileSync(new URL('../src/ui/toasts.ts', import.meta.url), 'utf8')

function galaxy(uid: number, stars: number, morph = 'DISC', established = true): Galaxy {
  return { uid, name: `Galaxy ${uid}`, stars, count: stars, morph, established } as unknown as Galaxy
}

function slot(sx: number, sy: number): EdgeSlot {
  return { uid: 1, name: 'G', count: 1, hot: false, sx, sy, x: 0, y: 0, angle: 0, vertical: false }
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
    expect(rows[0]).toMatchObject({ name: 'Galaxy 2', type: 'ELLIPTICAL', stars: 90, here: false })
    expect(rows[2].here).toBe(true)
    expect(rows[0].here).toBe(false)
  })

  test('the input array is not reordered', () => {
    const input = [galaxy(1, 5), galaxy(2, 50)]
    galaxyRows(input, null)
    expect(input.map((g) => g.uid)).toEqual([1, 2])
  })
})

describe('edge markers geometry', () => {
  test('a galaxy off the right edge gets a chevron on the inset edge, pointing right', () => {
    const s = slot(400, 100)
    edgePoint(s, 300, 200, EDGE_INSET_ART)
    expect(s.x).toBeCloseTo(300 - EDGE_INSET_ART, 6)
    expect(s.y).toBeCloseTo(100, 6)
    expect(s.angle).toBeCloseTo(0, 6)
  })

  test('a galaxy up and left lands on the nearer edge with its own angle', () => {
    const s = slot(-50, -50)
    edgePoint(s, 300, 200, EDGE_INSET_ART)
    expect(s.y).toBeCloseTo(EDGE_INSET_ART, 6)
    expect(s.x).toBeGreaterThan(EDGE_INSET_ART)
    expect(s.angle).toBeCloseTo((Math.atan2(-150, -200) * 180) / Math.PI, 6)
  })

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
    const panels = { help: panel(), calendar: panel(), log: panel(), settings: panel(), galaxies: panel() }
    const floating = new FloatingPanels(panels, () => {})
    floating.toggle('help')
    expect(floating.anyOpen).toBe(true)
    floating.toggle('galaxies')
    expect(panels.help.isOpen).toBe(false)
    expect(panels.galaxies.isOpen).toBe(true)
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
  })
})

describe('edge markers slide off panels', () => {
  const panel = { left: 0, top: 0, right: 300, bottom: 300 }

  test('a spot clear of every panel is kept as it is', () => {
    expect(freeOnEdge(900, 400, true, 1000, 800, 36, [panel])).toEqual({ x: 900, y: 400 })
  })

  test('a marker under a panel slides along its edge to the first clear spot', () => {
    const spot = freeOnEdge(20, 200, true, 1000, 800, 36, [panel])
    expect(spot).not.toBeNull()
    expect(spot!.x).toBe(20)
    expect(spot!.y).toBeGreaterThan(300)
    expect(overlapsAny(spot!.x, spot!.y, [panel])).toBe(false)
  })

  test('a marker on a horizontal edge slides in x', () => {
    const spot = freeOnEdge(200, 20, false, 1000, 800, 36, [panel])
    expect(spot).not.toBeNull()
    expect(spot!.y).toBe(20)
    expect(spot!.x).toBeGreaterThan(300)
  })

  test('no clear spot on the edge means no spot, so the marker is hidden', () => {
    const wall = { left: -10, top: -10, right: 1010, bottom: 810 }
    expect(freeOnEdge(20, 400, true, 1000, 800, 36, [wall])).toBeNull()
    expect(EDGE_STEP_CSS).toBeGreaterThan(0)
  })
})
