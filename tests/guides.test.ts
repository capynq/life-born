import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { actionForKey, escapeStep } from '../src/ui/actions'
import { CODEX_TABS } from '../src/ui/codex'
import { MANIFEST_FILE, parseManifest } from '../src/ui/guideManifest'
import { clampMark, frameSizeFor, frameView, placeGuide } from '../src/ui/guidePlace'
import { GUIDE_TEXT } from '../src/ui/guideText'
import { cardGuideOf, GUIDE_IDS, GUIDES, type GuideId } from '../src/ui/guides'

const ROOT = new URL('..', import.meta.url).pathname
const DIR = join(ROOT, 'public', 'guide')
const ACRONYMS = new Set(['UI', 'HUD'])
const shouting = (text: string): string[] => (text.match(/[A-Z]{2,}/g) ?? []).filter((word) => !ACRONYMS.has(word))

function pngSize(path: string): { w: number; h: number } {
  const bytes = readFileSync(path)
  return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) }
}

function sources(dir: string): string {
  return readdirSync(dir, { recursive: true })
    .map(String)
    .filter((name) => name.endsWith('.ts'))
    .map((name) => readFileSync(join(dir, name), 'utf8'))
    .join('\n')
}

describe('every window and tab has a [?] with a guide', () => {
  test('each guide id is reached by a [?] button (a literal one, the card by tab and kind, the codex by tab) or by the next-guide link of one', () => {
    const code = sources(join(ROOT, 'src', 'ui'))
    const literal = [...code.matchAll(/guideButton\('(\w+)'/g)].map((m) => m[1])
    const card = (['world', 'moon', 'rogue', 'star', 'binary', 'dwarf', 'neutron', 'cloud', 'hole', 'galaxy'] as const).map((kind) => cardGuideOf('main', kind))
    const buttons = new Set<string>([...literal, ...card, cardGuideOf('civ', 'world'), ...CODEX_TABS])
    const linked = GUIDE_IDS.filter((id) => buttons.has(id)).flatMap((id) => GUIDES[id].next ?? [])
    expect([...new Set([...buttons, ...linked])].sort()).toEqual([...GUIDE_IDS].sort())
    expect(code).toContain('setGuide(this.guide, this.current)')
  })

  test('one [?] per window: no guide with a button of its own is also another one\'s next guide', () => {
    const code = sources(join(ROOT, 'src', 'ui'))
    const literal = new Set([...code.matchAll(/guideButton\('(\w+)'/g)].map((m) => m[1]))
    expect(GUIDE_IDS.flatMap((id) => GUIDES[id].next ?? []).filter((id) => literal.has(id))).toEqual([])
  })

  test('the card guide follows the tab and the kind of body', () => {
    expect(cardGuideOf('civ', 'star')).toBe('civ')
    expect(cardGuideOf('main', 'moon')).toBe('world')
    expect(cardGuideOf('main', 'hole')).toBe('hole')
    expect(cardGuideOf('main', 'galaxy')).toBe('galaxy')
    expect(cardGuideOf('main', 'neutron')).toBe('star')
    expect(cardGuideOf('main', null)).toBe('star')
  })

  test('/ opens a guide and Esc closes an open guide before anything else', () => {
    expect(actionForKey('/')).toBe('guide')
    expect(escapeStep({ guideOpen: true, helpOpen: true, logOpen: false, following: true, settingsOpen: true })).toBe('closeGuide')
    expect(escapeStep({ guideOpen: false, helpOpen: false, logOpen: false, following: false, settingsOpen: true })).toBe('closeSettings')
  })
})

describe('guide words', () => {
  test('three to six steps per guide, each with one or two short lines in plain mixed case', () => {
    for (const id of GUIDE_IDS) {
      const steps = GUIDES[id].steps
      expect(steps.length).toBeGreaterThanOrEqual(3)
      expect(steps.length).toBeLessThanOrEqual(6)
      for (const step of steps) {
        const lines = GUIDE_TEXT[step.key]
        expect(lines).toBeDefined()
        expect(lines.length).toBeGreaterThanOrEqual(1)
        expect(lines.length).toBeLessThanOrEqual(2)
        for (const line of lines) {
          expect(line.length).toBeGreaterThan(0)
          expect(line.length).toBeLessThanOrEqual(44)
          expect(shouting(line)).toEqual([])
        }
      }
      expect(shouting(GUIDES[id].title)).toEqual([])
    }
  })

  test('no words without a step', () => {
    const keys = new Set(GUIDE_IDS.flatMap((id: GuideId) => GUIDES[id].steps.map((s) => s.key)))
    expect(Object.keys(GUIDE_TEXT).filter((key) => !keys.has(key))).toEqual([])
  })
})

describe('guide pictures', () => {
  const manifest = parseManifest(JSON.parse(readFileSync(join(DIR, MANIFEST_FILE), 'utf8')))

  test('the manifest parses', () => {
    expect(manifest).not.toBeNull()
  })

  test('every step has a picture, and every picture exists at 1x and 2x with the size the manifest says', () => {
    for (const id of GUIDE_IDS) {
      for (const step of GUIDES[id].steps) {
        const shot = manifest?.steps[step.key]
        expect(shot, step.key).toBeDefined()
        const size = manifest?.images[shot?.img ?? '']
        expect(size, step.key).toBeDefined()
        if (step.maybe !== true) {
          expect(shot?.mark ?? null, `${step.key} has a highlight`).not.toBeNull()
        }
        if (shot?.mark != null && size !== undefined) {
          const [x, y, w, h] = shot.mark
          expect(x >= 0 && y >= 0 && x + w <= size.w && y + h <= size.h, step.key).toBe(true)
        }
      }
    }
    for (const [img, size] of Object.entries(manifest?.images ?? {})) {
      const one = join(DIR, `${img}.png`)
      const two = join(DIR, `${img}@2x.png`)
      expect(existsSync(one), img).toBe(true)
      expect(existsSync(two), img).toBe(true)
      expect(pngSize(one)).toEqual(size)
      expect(pngSize(two)).toEqual({ w: size.w * 2, h: size.h * 2 })
    }
  })

  test('no stray files, and the whole set stays under 1.5 MB', () => {
    const named = new Set([MANIFEST_FILE, ...Object.keys(manifest?.images ?? {}).flatMap((img) => [`${img}.png`, `${img}@2x.png`])])
    const files = readdirSync(DIR)
    expect(files.filter((f) => !named.has(f))).toEqual([])
    const bytes = files.reduce((sum, f) => sum + statSync(join(DIR, f)).size, 0)
    expect(bytes).toBeLessThan(1.5 * 1024 * 1024)
  })
})

describe('guide placement', () => {
  const view = { w: 1280, h: 800 }
  const panel = { w: 328, h: 380 }
  const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

  test('beside a left window it sits right, beside a right window it sits left, never over the window', () => {
    const rail = { x: 16, y: 128, w: 280, h: 300 }
    const right = placeGuide(rail, panel, view)
    expect(right.side).toBe('right')
    expect(overlaps({ ...right, ...panel }, rail)).toBe(false)
    const card = { x: 984, y: 16, w: 280, h: 560 }
    const left = placeGuide(card, panel, view)
    expect(left.side).toBe('left')
    expect(overlaps({ ...left, ...panel }, card)).toBe(false)
  })

  test('beside the card it slides down clear of the breadcrumb at the top', () => {
    const card = { x: 984, y: 16, w: 280, h: 603 }
    const crumb = { x: 483, y: 16, w: 315, h: 32 }
    const at = placeGuide(card, { w: 328, h: 340 }, view, [crumb])
    expect(at.side).toBe('left')
    expect(overlaps({ ...at, w: 328, h: 340 }, crumb)).toBe(false)
    expect(overlaps({ ...at, w: 328, h: 340 }, card)).toBe(false)
  })

  test('at 1440 the watch guide clears the dock and the card', () => {
    const wide = { w: 1440, h: 800 }
    const strip = { x: 380, y: 635, w: 680, h: 81 }
    const others = [
      { x: 317, y: 740, w: 806, h: 44 },
      { x: 1144, y: 16, w: 280, h: 539 },
      { x: 16, y: 16, w: 280, h: 100 },
      { x: 16, y: 124, w: 280, h: 305 },
    ]
    const box = { ...placeGuide(strip, { w: 328, h: 227 }, wide, others), w: 328, h: 227 }
    expect([strip, ...others].some((o) => overlaps(box, o))).toBe(false)
  })

  test('a wide window at the bottom gets the guide above it', () => {
    const dock = { x: 282, y: 738, w: 716, h: 46 }
    const at = placeGuide(dock, panel, view)
    expect(at.side).toBe('above')
    expect(overlaps({ ...at, ...panel }, dock)).toBe(false)
  })

  test('on a narrow screen it docks to the side away from the window, and without a window it is centred', () => {
    const narrow = { w: 600, h: 400 }
    const at = placeGuide({ x: 300, y: 10, w: 290, h: 380 }, panel, narrow)
    expect(at.side).toBe('dock')
    expect(at.x).toBe(8)
    expect(placeGuide(null, panel, view)).toEqual({ x: 476, y: 210, side: 'centre' })
  })

  test('the picture frame centres on the highlight and stays inside the picture', () => {
    expect(frameView({ w: 700, h: 60 }, { w: 300, h: 196 }, { x: 600, y: 10, w: 40, h: 30 })).toEqual({ x: 400, y: 0, w: 300, h: 60 })
    expect(frameView({ w: 700, h: 60 }, { w: 300, h: 196 }, { x: 10, y: 10, w: 40, h: 30 })).toEqual({ x: 0, y: 0, w: 300, h: 60 })
    expect(frameView({ w: 300, h: 600 }, { w: 300, h: 196 }, { x: 0, y: 300, w: 300, h: 40 })).toEqual({ x: 0, y: 222, w: 300, h: 196 })
    expect(frameView({ w: 300, h: 600 }, { w: 300, h: 196 }, null)).toEqual({ x: 0, y: 202, w: 300, h: 196 })
    expect(frameView({ w: 900, h: 600 }, { w: 300, h: 196 }, null)).toEqual({ x: 300, y: 202, w: 300, h: 196 })
  })

  test('a guide’s frame grows to its widest and tallest highlight, up to a cap and never past its pictures, so no highlighted text is cut (LB-130 smoke)', () => {
    const min = { w: 300, h: 196 }
    const cap = { w: 600, h: 340 }
    expect(frameSizeFor([{ w: 620, h: 312 }], [{ x: 21, y: 48, w: 578, h: 26 }], min, cap)).toEqual({ w: 590, h: 196 })
    expect(frameSizeFor([{ w: 300, h: 1136 }], [{ x: 21, y: 613, w: 258, h: 323 }], min, cap)).toEqual({ w: 300, h: 335 })
    expect(frameSizeFor([{ w: 300, h: 120 }], [null, { x: 0, y: 0, w: 40, h: 20 }], min, cap)).toEqual({ w: 300, h: 120 })
    expect(frameSizeFor([{ w: 372, h: 190 }], [{ x: 242, y: 62, w: 77, h: 22 }], min, cap)).toEqual({ w: 372, h: 190 })
    expect(frameSizeFor([{ w: 676, h: 123 }], [{ x: 156, y: 15, w: 448, h: 48 }], min, cap)).toEqual({ w: 460, h: 123 })
    expect(frameSizeFor([{ w: 968, h: 800 }, { w: 480, h: 320 }], [{ x: 0, y: 0, w: 900, h: 700 }], min, cap)).toEqual(cap)
  })

  test('a highlight bigger than the frame is clamped to the slice shown', () => {
    expect(clampMark({ x: 10, y: 20, w: 500, h: 30 }, { x: 0, y: 0, w: 300, h: 196 })).toEqual({ x: 10, y: 20, w: 290, h: 30 })
    expect(clampMark({ x: 40, y: 50, w: 20, h: 20 }, { x: 0, y: 0, w: 300, h: 196 })).toEqual({ x: 40, y: 50, w: 20, h: 20 })
  })
})
