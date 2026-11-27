import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { BAND_H, BAND_W, GLOBE_W, SHIFT_W, TEMP_H, TEMP_W } from '../src/ui/cardPictures'
import { CARD_UNIT, cardUnitPx, SPRITE_ART } from '../src/ui/cardUnit'
import { CELL_H, CELL_W, CIV_SPARK_H, CIV_SPARK_W } from '../src/ui/civTab'
import { EMBLEM_LARGE, EMBLEM_SMALL, emblemUrl } from '../src/ui/civIcons'
import { GALAXY_SPARK_H, GALAXY_SPARK_W } from '../src/ui/infoCardHistory'
import { SLOT_ART_SIZE } from '../src/ui/planetStrip'
import { CARD_PORTRAIT_ART } from '../src/ui/portrait'
import { CARD_STAR_ART } from '../src/ui/starPortrait'

/* The info card's one pixel unit (LB-127): every card picture is its art size times one unit, the unit is whole device pixels at every UI scale and ratio, the portraits share one size and frame, and the card's borders use the two line tokens. */

const CSS = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8').replace(new RegExp('/\\*[\\s\\S]*?\\*/', 'g'), '')
const read = (file: string): string => readFileSync(new URL(`../src/ui/${file}`, import.meta.url), 'utf8')

interface Rule {
  selector: string
  decls: string[]
}

function rules(): Rule[] {
  const out: Rule[] = []
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    out.push({ selector: m[1].trim(), decls: m[2].split(';').map((d) => d.trim()).filter((d) => d !== '') })
  }
  return out
}

const PICTURES = ['strip-canvas', 'card-portrait', 'star-portrait', 'card-orbit', 'card-temp', 'card-spark', 'card-civ-spark', 'card-pic', 'card-ladder-step', 'card-tab-icon', 'card-kind', 'card-hand-mark', 'hand-pic', 'hand-pip', 'card-civ-emblem', 'card-civ-pic', 'strip-pip', 'hand-emblem', 'card-name-edit']
const CARD_FILES = ['cardPictures.ts', 'civTab.ts', 'worldTab.ts', 'planetStrip.ts', 'cardTabs.ts', 'cardFrame.ts', 'handBar.ts', 'infoCardDom.ts', 'infoCardHistory.ts', 'cardLadder.ts', 'cardGlyphs.ts', 'morphNote.ts']

describe('the card unit', () => {
  test('is CARD_UNIT at scale 1 and whole device pixels at every scale and ratio', () => {
    expect(CARD_UNIT).toBe(2)
    expect(cardUnitPx(1, 1)).toBe(2)
    expect(cardUnitPx(1, 2)).toBe(2)
    expect(cardUnitPx(1.25, 2)).toBe(2.5)
    expect(cardUnitPx(1.5, 1)).toBe(3)
    expect(cardUnitPx(1.25, 1)).toBe(2)
    expect(cardUnitPx(1, 1.5)).toBe(2)
    for (const scale of [0.75, 1, 1.1, 1.25, 1.5, 2]) {
      for (const ratio of [1, 1.25, 1.5, 2, 2.5, 3]) {
        const unit = cardUnitPx(scale, ratio)
        const device = unit * ratio
        expect(Math.abs(device - Math.round(device))).toBeLessThan(1e-9)
        expect(device).toBeGreaterThanOrEqual(1)
        expect(unit).toBeLessThanOrEqual(CARD_UNIT * scale + 1e-9)
      }
    }
  })

  test('every card art size is a whole number of art pixels', () => {
    const sizes = [CARD_PORTRAIT_ART, CARD_STAR_ART, SLOT_ART_SIZE, SPRITE_ART, BAND_W, BAND_H, TEMP_W, TEMP_H, SHIFT_W, GLOBE_W, GALAXY_SPARK_W, GALAXY_SPARK_H, CIV_SPARK_W, CIV_SPARK_H, CELL_W, CELL_H, ...EMBLEM_SMALL, ...EMBLEM_LARGE]
    for (const size of sizes) {
      expect(Number.isInteger(size)).toBe(true)
      expect(size).toBeGreaterThan(0)
    }
    expect(EMBLEM_LARGE).toEqual([EMBLEM_SMALL[0] * 2, EMBLEM_SMALL[1] * 2])
  })

  test('one rule sizes every card picture as art times the unit, with square pixels', () => {
    const art = rules().find((r) => r.selector.startsWith('.panel.card :is(.art'))
    expect(art).toBeDefined()
    expect(art?.decls).toContain('width: calc(var(--card-unit) * var(--art-w, 8))')
    expect(art?.decls).toContain('height: calc(var(--card-unit) * var(--art-h, 8))')
    expect(art?.decls).toContain('image-rendering: pixelated')
    expect(CSS).toContain('--card-unit: calc(2px * var(--ui-scale))')
  })

  test('no card picture carries a hand-typed size in the style sheet', () => {
    const bad: string[] = []
    for (const r of rules()) {
      if (!PICTURES.some((name) => new RegExp(`\\.${name}(?![\\w-])`).test(r.selector))) {
        continue
      }
      for (const d of r.decls) {
        if (/^(width|height|min-width|min-height|max-width|max-height)\s*:/.test(d) && !d.includes('var(--card-unit)') && !/:\s*(auto|none|100%)$/.test(d)) {
          bad.push(`${r.selector} { ${d} }`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  test('no card module sets a picture size by hand: canvases go through artCanvas, sprites through artBox', () => {
    for (const file of CARD_FILES) {
      const src = read(file)
      expect({ file, hits: src.match(/\.(width|height)\s*=[^=]|style\.(width|height)|presenter\.resize/g) ?? [] }).toEqual({ file, hits: [] })
    }
  })
})

describe('one card design', () => {
  test('the portraits share one art size and one frame, and the galaxy picture row wears the same frame', () => {
    expect(CARD_STAR_ART).toBe(CARD_PORTRAIT_ART)
    const dom = read('infoCardDom.ts')
    expect(dom).toContain('new PlanetPortrait(true)')
    expect(dom).toContain('new StarPortrait(true)')
    expect(dom.match(/classList\.add\('card-frame'\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
    expect(dom).toContain("'card-frame card-galaxy-pics'")
    const frame = rules().find((r) => r.selector === '.card-frame')
    expect(frame?.decls).toContain('border: var(--line-frame) solid var(--border)')
  })

  test('the card borders use the line tokens, and the attention gold is one token', () => {
    const bad: string[] = []
    for (const r of rules()) {
      if (!/\.(card|hand|strip)/.test(r.selector)) {
        continue
      }
      for (const d of r.decls) {
        const focus = d.startsWith('outline') && r.selector.includes(':focus-visible')
        if (/^(border|outline)[\w-]*\s*:/.test(d) && /\d+(\.\d+)?px/.test(d) && !focus) {
          bad.push(`${r.selector} { ${d} }`)
        }
        if (/#ffd27a|#b38b3a/i.test(d)) {
          bad.push(`${r.selector} { ${d} }`)
        }
      }
    }
    expect(bad).toEqual([])
    expect(CSS).toMatch(/--line-frame:/)
    expect(CSS).toMatch(/--line-rule:/)
    expect(CSS).toMatch(/--attn:/)
  })
})

describe('the emblem', () => {
  let log: string[] = []
  const fake = {
    createElement: (): unknown => {
      const canvas = { width: 0, height: 0, getContext: (): unknown => ctx, toDataURL: (): string => `${canvas.width}x${canvas.height}|${log.join(';')}` }
      const ctx = { fillStyle: '', fillRect: (x: number, y: number, w: number, h: number): void => void log.push(`${ctx.fillStyle}@${x},${y},${w},${h}`) }
      return canvas
    },
  }

  test('the small emblem every other window draws is the same pixels as before; the card draws it at twice the art', () => {
    const g = globalThis as { document?: unknown }
    const held = g.document
    g.document = fake
    try {
      let h = 0x811c9dc5
      for (const [seed, civ, hue] of [[1, 0, '#4a8fe0'], [77, 3, '#e0604a'], [123456, 11, '#7ad06b'], [9, 40, '#c8a0ff']] as const) {
        log = []
        const url = emblemUrl(seed, civ, hue)
        for (let i = 0; i < url.length; i++) {
          h = Math.imul(h ^ url.charCodeAt(i), 0x01000193) >>> 0
        }
      }
      expect(h.toString(16)).toBe('b141ea35')
      log = []
      expect(emblemUrl(5, 2, '#4a8fe0', 0, true).startsWith('14x16|')).toBe(true)
    } finally {
      g.document = held
    }
  })
})
