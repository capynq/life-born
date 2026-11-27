import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { BAND_H, BAND_W, GLOBE_W, SHIFT_W, TEMP_H, TEMP_W } from '../src/ui/cardPictures'
import { applyArtUnit, ART_UNIT, artUnitPx, PORTRAIT_ART, SMALL_ART, SPRITE_ART } from '../src/ui/artUnit'
import { CELL_H, CELL_W, CIV_SPARK_H, CIV_SPARK_W } from '../src/ui/civTab'
import { RAIL_SPARK_H, RAIL_SPARK_W } from '../src/ui/civRail'
import { EMBLEM_LARGE, EMBLEM_SMALL, emblemUrl } from '../src/ui/civIcons'
import { GALAXY_SPARK_H, GALAXY_SPARK_W } from '../src/ui/infoCardHistory'
import { SLOT_ART_SIZE } from '../src/ui/planetStrip'
import { CARD_PORTRAIT_ART } from '../src/ui/portrait'
import { CARD_STAR_ART } from '../src/ui/starPortrait'
import { areaColumns, WATCH_AREA_H } from '../src/ui/watchArea'

/* The HUD's one pixel unit (LB-127): every picture in every window is its art size times one unit, the unit is whole device pixels at every UI scale and ratio, the picture sizes are few and named, and the windows share the line tokens, the one attention gold and the three type sizes. */

const CSS = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8').replace(new RegExp('/\\*[\\s\\S]*?\\*/', 'g'), '')
const read = (file: string): string => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
const list = (dir: string): string[] => readdirSync(new URL(`../src/${dir}`, import.meta.url)).filter((f) => f.endsWith('.ts')).map((f) => `${dir}/${f}`)

/* Every module that builds a HUD window. The [?] guides show screenshots, not art, and belong to their own task. */
const MODULES = [...list('ui').filter((f) => !f.startsWith('ui/guide')), ...list('app'), ...list('app/phases')]

/* Where code sets a size for a reason other than a picture's box: the unit's own helpers, the emblem canvases drawn once at their art size, the camera's view size, and the watch strip's fill bars (percentages). */
const SIZE_SETTERS: Record<string, number> = { 'ui/artUnit.ts': 2, 'ui/civIcons.ts': 2, 'app/viewFit.ts': 2, 'ui/watchStrip.ts': 2 }

interface Rule {
  selector: string
  decls: string[]
  phone: boolean
}

function rules(): Rule[] {
  const out: Rule[] = []
  const phoneAt = CSS.indexOf('@media (max-width: 520px)')
  const phoneEnd = phoneAt < 0 ? -1 : CSS.indexOf('\n}\n', phoneAt)
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const at = m.index ?? 0
    out.push({ selector: m[1].trim(), decls: m[2].split(';').map((d) => d.trim()).filter((d) => d !== ''), phone: phoneAt >= 0 && at > phoneAt && at < phoneEnd })
  }
  return out
}

/* A selector whose subject is a picture: its last compound names an .art element, a canvas, an svg or an img, a picture class by name, or a class named for one (emblem, icon, pic, spark, portrait, pip, glyph). The guide's screenshots are photographs of the HUD, not art. */
const PICTURE_NAMES = ['strip-canvas', 'card-portrait', 'star-portrait', 'galaxy-portrait', 'card-orbit', 'card-temp', 'card-spark', 'card-civ-spark', 'card-pic', 'card-ladder-step', 'card-tab-icon', 'card-kind', 'card-hand-mark', 'hand-pic', 'hand-pip', 'card-civ-emblem', 'card-civ-pic', 'strip-pip', 'hand-emblem', 'civ-spark', 'civ-emblem', 'civ-icon', 'watch-area', 'saved-pip', 'story-kind']
/* A pseudo-element (a marker drawn beside a picture) is its own box, not the picture. */
const PICTURE_CLASS = /\.[\w-]*(emblem|icon|-pic|spark|portrait|pip|glyph)(?![\w-])/
const NOT_ART = /guide-(img|shot)/

function isPictureSelector(selector: string): boolean {
  return selector.split(',').some((part) => {
    const last = part.trim().split(/\s*[\s>+~]\s*/).at(-1) ?? ''
    if (NOT_ART.test(last) || last.includes('::')) {
      return false
    }
    const bare = last.replace(/:[\w-]+(\([^)]*\))?/g, '')
    return /(^|[^\w-])(canvas|svg|img)(?![\w-])/.test(bare) || /\.art(?![\w-])/.test(bare) || PICTURE_CLASS.test(bare) || PICTURE_NAMES.some((name) => new RegExp(`\\.${name}(?![\\w-])`).test(bare))
  })
}

function handSizes(css: string): string[] {
  const bad: string[] = []
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim()
    if (selector === ':where(#ui) .art' || !isPictureSelector(selector)) {
      continue
    }
    for (const d of m[2].split(';').map((x) => x.trim())) {
      if (/^(width|height|min-width|min-height|max-width|max-height|background-size)\s*:/.test(d) && !/:\s*(auto|none|100%)$/.test(d)) {
        bad.push(`${selector} { ${d} }`)
      }
    }
  }
  return bad
}

function fractionalUnits(css: string): number[] {
  return [...css.matchAll(/var\(--unit\)\s*\*\s*(-?[\d.]+)|(-?[\d.]+)\s*\*\s*var\(--unit\)/g)].map((m) => Number(m[1] ?? m[2])).filter((n) => !Number.isInteger(n))
}

describe('the HUD unit', () => {
  test('is ART_UNIT at scale 1 and whole device pixels at every scale and ratio', () => {
    expect(ART_UNIT).toBe(2)
    expect(artUnitPx(1, 1)).toBe(2)
    expect(artUnitPx(1, 2)).toBe(2)
    expect(artUnitPx(1.25, 2)).toBe(2.5)
    expect(artUnitPx(1.5, 1)).toBe(3)
    expect(artUnitPx(1.25, 1)).toBe(2)
    expect(artUnitPx(1, 1.5)).toBe(2)
    for (const scale of [0.75, 1, 1.1, 1.25, 1.5, 2]) {
      for (const ratio of [1, 1.25, 1.5, 2, 2.5, 3]) {
        const unit = artUnitPx(scale, ratio)
        const device = unit * ratio
        expect(Math.abs(device - Math.round(device))).toBeLessThan(1e-9)
        expect(device).toBeGreaterThanOrEqual(1)
        expect(unit).toBeLessThanOrEqual(ART_UNIT * scale + 1e-9)
      }
    }
  })

  test('the picture sizes are few, named and whole', () => {
    expect([PORTRAIT_ART, SMALL_ART, SPRITE_ART]).toEqual([72, 21, 9])
    expect(CARD_PORTRAIT_ART).toBe(PORTRAIT_ART)
    expect(CARD_STAR_ART).toBe(PORTRAIT_ART)
    expect(SLOT_ART_SIZE).toBe(SMALL_ART)
    expect(EMBLEM_LARGE).toEqual([EMBLEM_SMALL[0] * 2, EMBLEM_SMALL[1] * 2])
    const sizes = [BAND_W, BAND_H, TEMP_W, TEMP_H, SHIFT_W, GLOBE_W, GALAXY_SPARK_W, GALAXY_SPARK_H, CIV_SPARK_W, CIV_SPARK_H, RAIL_SPARK_W, RAIL_SPARK_H, CELL_W, CELL_H, WATCH_AREA_H, ...EMBLEM_SMALL, ...EMBLEM_LARGE]
    for (const size of sizes) {
      expect(Number.isInteger(size)).toBe(true)
      expect(size).toBeGreaterThan(0)
    }
  })

  test('one rule sizes every picture in the HUD as art times the unit, with square pixels', () => {
    const art = rules().filter((r) => r.selector === ':where(#ui) .art')
    expect(art.length).toBe(1)
    expect(art[0].decls).toContain('width: calc(var(--unit) * var(--art-w, 8))')
    expect(art[0].decls).toContain('height: calc(var(--unit) * var(--art-h, 8))')
    expect(art[0].decls).toContain('image-rendering: pixelated')
    expect(CSS).toContain('--unit: calc(2px * var(--ui-scale))')
    expect(rules().filter((r) => r.decls.some((d) => d.startsWith('image-rendering'))).map((r) => r.selector)).toEqual([':where(#ui) .art'])
    expect(CSS.match(/--art-[wh]\s*:/g) ?? []).toEqual([])
  })

  test('no picture in any window carries a hand-typed size in the style sheet', () => {
    expect(handSizes(CSS)).toEqual([])
  })

  test('the size check catches a hand size on a picture class, on a compound, on a state and in a group', () => {
    expect(handSizes('.civ-emblem { width: 13px }').length).toBe(1)
    expect(handSizes('.civ-icon.is-x { width: 13px }').length).toBe(1)
    expect(handSizes('.watch-mark .civ-icon:hover { height: calc(18px * var(--ui-scale)) }').length).toBe(1)
    expect(handSizes('.a, .card-orbit { width: 10px }').length).toBe(1)
    expect(handSizes('.panel canvas { max-width: 40px }').length).toBe(1)
    expect(handSizes('.hand-pics { min-height: 4px }')).toEqual([])
    expect(handSizes('.civ-icon { width: auto }')).toEqual([])
    expect(fractionalUnits('a { width: calc(var(--unit) * 1.5) }')).toEqual([1.5])
  })

  test('every unit multiple in the style sheet is whole, so nothing lands between device pixels', () => {
    expect([...CSS.matchAll(/var\(--unit\)\s*\*/g)].length).toBeGreaterThan(20)
    expect(fractionalUnits(CSS)).toEqual([])
  })

  test('no HUD module sets a picture size by hand: canvases go through artCanvas, sprites and emblems through artBox', () => {
    const found: Record<string, number> = {}
    for (const file of MODULES) {
      const hits = read(file).match(/\.(width|height)\s*=[^=]|style\.(width|height)|presenter\.resize|\swidth="|\sheight="/g) ?? []
      if (hits.length > 0) {
        found[file] = hits.length
      }
    }
    expect(found).toEqual(SIZE_SETTERS)
  })

  test('button glyphs and the morph glyph are .art at 8 by 8', () => {
    expect(read('ui/icons.ts')).toContain('<svg class="art" style="--art-w:8;--art-h:8" viewBox="0 0 8 8"')
    expect(read('ui/morphNote.ts')).toContain('<svg class="art" style="--art-w:8;--art-h:8" viewBox="0 0 8 8"')
  })
})

describe('whole device pixels', () => {
  const PICTURE_HOLDERS = ['.controls', '.watch-strip', '.watch-mark', '.watch-now', '.watch-seg']

  test('no length is a bare scale product: each is a --s token rounded to the device pixel grid', () => {
    const loose = CSS.replace(/--s\d+:[^;]*;/g, '').replace(/--(fs|unit)[\w-]*:[^;]*;/g, '')
    expect(loose.match(/[\d.]+px\s*\*\s*var\(--ui-scale\)/g) ?? []).toEqual([])
    const defined = [...CSS.matchAll(/--s(\d+):\s*round\(calc\(\1px \* var\(--ui-scale\)\), var\(--(q|dp)\)\);/g)].map((m) => m[1])
    expect(defined.length).toBeGreaterThan(10)
    const used = new Set([...CSS.matchAll(/var\(--s(\d+)\)/g)].map((m) => m[1]))
    expect(defined.filter((n) => !used.has(n))).toEqual([])
    expect([...used].filter((n) => !defined.includes(n))).toEqual([])
  })

  test('a line is its ratio times the font size rounded to the device grid, and no rule sets a bare line ratio', () => {
    const lines = rules().flatMap((r) => r.decls.filter((d) => d.startsWith('line-height')).map((d) => [r.selector.replace(/\s+/g, ' '), d]))
    expect(lines.filter(([sel]) => sel !== '#ui, #ui *').map((l) => l.join(' { '))).toEqual([])
    expect(lines.some(([sel, d]) => sel === '#ui, #ui *' && d.includes('round(calc(var(--lh) * 1em - var(--odd)), var(--q))'))).toBe(true)
  })

  test('the unit writer also publishes the device pixel and the odd unit', () => {
    const set: Record<string, string> = {}
    const root = { style: { setProperty: (k: string, v: string): void => void (set[k] = v) } } as unknown as HTMLElement
    const g = globalThis as { window?: unknown }
    const held = g.window
    g.window = { devicePixelRatio: 1.5 }
    try {
      applyArtUnit(root, 1)
    } finally {
      g.window = held
    }
    expect(set['--unit']).toBe('2px')
    expect(Number.parseFloat(set['--dp']) * 1.5).toBeCloseTo(1, 9)
    expect(Number.parseFloat(set['--odd-u']) * 1.5).toBeCloseTo(1, 9)
  })

  test('a window that holds pictures is not centred with a percentage transform, so its origin is whole', () => {
    const bad = rules().filter((r) => PICTURE_HOLDERS.includes(r.selector) && r.decls.some((d) => /^(transform|translate)\s*:.*%/.test(d)))
    expect(bad.map((r) => r.selector)).toEqual([])
  })
})

describe('one HUD design', () => {
  test('the portraits share one art size and one frame, the galaxy too', () => {
    const dom = read('ui/infoCardDom.ts')
    expect(dom).toContain('new PlanetPortrait()')
    expect(dom).toContain('new StarPortrait()')
    expect(dom).toContain('new GalaxyPortrait()')
    expect(dom.match(/classList\.add\('card-frame'\)/g)?.length ?? 0).toBe(3)
    const frame = rules().find((r) => r.selector === '.card-frame')
    expect(frame?.decls).toContain('border: var(--line-frame) solid var(--border)')
  })

  test('every border and outline in the HUD is a line token, and the attention gold is one token', () => {
    const bad: string[] = []
    for (const r of rules()) {
      for (const d of r.decls) {
        if (/^(border|outline)(?!-radius)[\w-]*\s*:/.test(d) && /\d+(\.\d+)?px/.test(d)) {
          bad.push(`${r.selector} { ${d} }`)
        }
        if (/#ffd27a|#ffc65c|#b38b3a/i.test(d) && !d.startsWith('--attn')) {
          bad.push(`${r.selector} { ${d} }`)
        }
      }
    }
    expect(bad).toEqual([])
    expect(CSS).toMatch(/--line-frame: 2px/)
    expect(CSS).toMatch(/--line-rule: 1px/)
    expect(CSS).toMatch(/--attn: #ffd27a/)
  })

  test('text takes one of the three sizes or the display size, outside the phone layout', () => {
    const bad: string[] = []
    for (const r of rules()) {
      for (const d of r.decls) {
        if (/^font-size\s*:/.test(d) && !/var\(--fs(-sm|-xs|-xl)?\)|inherit/.test(d) && !r.phone) {
          bad.push(`${r.selector} { ${d} }`)
        }
      }
    }
    expect(bad).toEqual([])
  })
})

describe('the watch strip area line', () => {
  test('is whole art pixels: one row per column inside the stage, none outside', () => {
    const rows = areaColumns({ xs: [0.25, 0.5, 0.75], ys: [0, 1, 0.5], low: 0, top: 9 }, 41)
    expect(rows.length).toBe(41)
    expect(rows.slice(0, 10).every((y) => y === -1)).toBe(true)
    expect(rows[10]).toBe(WATCH_AREA_H - 1)
    expect(rows[20]).toBe(0)
    expect(rows[30]).toBe(Math.round(0.5 * (WATCH_AREA_H - 1)))
    expect(rows.slice(31).every((y) => y === -1)).toBe(true)
    expect(rows.every((y) => Number.isInteger(y) && y < WATCH_AREA_H)).toBe(true)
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
