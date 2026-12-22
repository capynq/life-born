import { describe, expect, test } from 'bun:test'
import { CivShields, type CivShieldsDeps } from '../src/app/civShields'
import { homeKindOf } from '../src/app/homeKind'
import type { WorldRow } from '../src/app/worldWatch'
import { CIV_FLAG } from '../src/features/civs/frame'
import { WORLD_ROW_UNDER } from '../src/features/worlds/frame'
import { CIV_HUES, CIV_INK_HEX, edgeInk, fillInk, INK_BASE } from '../src/render/civInk'
import { STAGE } from '../src/systems/civ/config'
import { lightOfLum, planetStateFor } from '../src/systems/classify'
import { holdsHiddenOcean, isHabitable } from '../src/systems/habitability'
import { specFor } from '../src/systems/specMemo'
import type { PlanetSpec } from '../src/systems/types'
import { EMBLEM_LARGE, EMBLEM_SMALL } from '../src/ui/civIcons'
import { ChargeBook } from '../src/ui/shieldCharge'
import { CHARGE_BOOK, CHARGE_LARGE, CHARGE_SMALL, EVERY_CHARGE, type HomeKind } from '../src/ui/shieldCharges.constants'
import { shieldUrl } from '../src/ui/shieldImage'
import { chargeRowsOf, formOf, outlineOf, rimOf, shieldPixels, type ShieldLook } from '../src/ui/shieldPixels'
import { BAR, CHARGE_AT, GEM, type ShieldForm, VOID_HEX } from '../src/ui/shieldShape.constants'

const SEED = 3
const HOMES: readonly HomeKind[] = ['sea', 'land', 'ice', 'desert']
const FORMS: readonly ShieldForm[] = [...HOMES, 'banner']
const SIZES = [true, false]
const look = (over: Partial<ShieldLook> = {}): ShieldLook => ({ home: 'land', charge: 'stag', hue: 3, pattern: 0, stars: false, brokeAway: false, gone: false, ...over })
const picture = (l: ShieldLook, large: boolean): string => shieldPixels(l, large).map((hex) => hex ?? '.').join()

describe('charges', () => {
  test('every charge has a full drawing in both sizes, and no two are the same picture', () => {
    for (const large of SIZES) {
      const [w, h] = large ? CHARGE_LARGE : CHARGE_SMALL
      const seen = new Map<string, string>()
      for (const charge of EVERY_CHARGE) {
        const rows = chargeRowsOf(charge, large)
        expect(rows.length).toBe(h)
        expect(rows.every((row) => row.length === w && /^[.#+o]+$/.test(row))).toBe(true)
        const drawn = picture(look({ charge }), large)
        expect(`${charge} like ${seen.get(drawn) ?? 'none'}`).toBe(`${charge} like none`)
        seen.set(drawn, charge)
      }
      const outlines = new Set(EVERY_CHARGE.map((charge) => chargeRowsOf(charge, large).join().replace(/[+]/g, '#')))
      expect(outlines.size).toBe(EVERY_CHARGE.length)
    }
  })

  test('at the small size the lit pixels of any two charges differ in three places or more', () => {
    const lit = EVERY_CHARGE.map((charge) => [...chargeRowsOf(charge, false).join('')].map((ch) => ch === '#' || ch === '+'))
    const close: string[] = []
    lit.forEach((a, i) => {
      for (let j = 0; j < i; j++) {
        if (a.filter((on, k) => on !== lit[j][k]).length < 3) {
          close.push(`${EVERY_CHARGE[i]} ${EVERY_CHARGE[j]}`)
        }
      }
    })
    expect(close).toEqual([])
  })

  test('every charge fits inside the rim of every shield in both sizes, clear of the gem and the bar', () => {
    const bad: string[] = []
    for (const large of SIZES) {
      const size = large ? 'large' : 'small'
      for (const form of FORMS) {
        const inside = outlineOf(form, large)
        const rim = rimOf(form, large)
        const top = form === 'banner' ? CHARGE_AT[size].banner : CHARGE_AT[size].shield
        for (const charge of EVERY_CHARGE) {
          chargeRowsOf(charge, large).forEach((row, dy) => {
            for (let dx = 0; dx < row.length; dx++) {
              const x = CHARGE_AT[size].x + dx
              const y = top + dy
              const taken = form === 'banner' ? y <= BAR[size].length : GEM[size].some(([gx, gy]) => gx === x && gy === y)
              if (row[dx] !== '.' && (!inside(x, y) || rim(x, y) || taken)) {
                bad.push(`${charge} ${form} ${size} ${x},${y}`)
              }
            }
          })
        }
      }
    }
    expect(bad).toEqual([])
  })

  test('a book holds no charge of another, and a charge comes from the seed, the id and the birth world only', () => {
    const all = HOMES.flatMap((home) => [...CHARGE_BOOK[home]])
    expect(new Set(all).size).toBe(all.length)
    for (const home of HOMES) {
      for (let civ = 0; civ < 60; civ++) {
        const charge = new ChargeBook(SEED).of(civ, home)
        expect(new ChargeBook(SEED).of(civ, home)).toBe(charge)
        expect(CHARGE_BOOK[home] as readonly string[]).toContain(charge)
      }
    }
    const order = (seed: number): string => Array.from({ length: 14 }, (_, civ) => new ChargeBook(seed).of(civ, 'land')).join()
    expect(new Set([1, 2, 3, 4].map(order)).size).toBe(4)
  })

  test('peoples of one kind founded one after another all bear different charges until the book is out', () => {
    const book = new ChargeBook(SEED)
    for (const home of [...HOMES, null]) {
      const size = home === null ? EVERY_CHARGE.length : CHARGE_BOOK[home].length
      for (const from of [0, 17, 101]) {
        expect(new Set(Array.from({ length: size }, (_, k) => book.of(from + k, home))).size).toBe(size)
      }
    }
  })
})

describe('the shape is the home world', () => {
  test('each class of world that minds can rise on maps to its shape', () => {
    const seen = new Map<string, Set<HomeKind>>()
    const wetter = (p: PlanetSpec): PlanetSpec => ({ ...p, wet: true })
    for (let sys = 1; sys < 1500; sys++) {
      for (const planet of specFor(SEED, sys).planets) {
        for (const lum of [0.05, 0.4, 1, 3]) {
          const state = planetStateFor(wetter(planet), lightOfLum(lum))
          const under = holdsHiddenOcean(state)
          if (under || isHabitable(state)) {
            const kinds = seen.get(state.cls) ?? new Set()
            seen.set(state.cls, kinds.add(homeKindOf(planet, under)))
          }
        }
      }
    }
    expect([...seen].map(([cls, kinds]) => `${cls}: ${[...kinds].sort().join(' ')}`).sort()).toEqual(['icy-ocean: ice', 'ocean: sea', 'temperate: desert land'])
  })

  test('the four shapes and the banner are five outlines in both sizes', () => {
    for (const large of SIZES) {
      const [w, h] = large ? EMBLEM_LARGE : EMBLEM_SMALL
      const outlines = FORMS.map((form) => Array.from({ length: w * h }, (_, i) => outlineOf(form, large)(i % w, Math.floor(i / w))).join())
      expect(new Set(outlines).size).toBe(FORMS.length)
    }
  })
})

describe('the story on a shield', () => {
  const at = (l: ShieldLook, x: number, y: number, large = true): string | undefined => shieldPixels(l, large)[y * (large ? EMBLEM_LARGE : EMBLEM_SMALL)[0] + x]
  const hex = (ink: number): string => CIV_INK_HEX[ink - INK_BASE]

  test('a people wears its map hue and texture', () => {
    for (let hue = 0; hue < CIV_HUES; hue++) {
      for (const large of SIZES) {
        const colours = new Set(shieldPixels(look({ hue }), large))
        expect(colours.has(hex(fillInk(hue)))).toBe(true)
        expect(colours.has(hex(edgeInk(hue)))).toBe(true)
      }
    }
    for (const large of SIZES) {
      expect(new Set([0, 1, 2, 3].map((pattern) => picture(look({ pattern }), large))).size).toBe(4)
    }
  })

  test('among the stars: a gold gem at the foot, and nothing else changes', () => {
    for (const home of HOMES) {
      for (const large of SIZES) {
        const plain = shieldPixels(look({ home }), large)
        const stars = shieldPixels(look({ home, stars: true }), large)
        const [w] = large ? EMBLEM_LARGE : EMBLEM_SMALL
        const moved = stars.flatMap((c, i) => (c === plain[i] ? [] : [`${i % w},${Math.floor(i / w)},${c}`]))
        expect(moved).toEqual(GEM[large ? 'large' : 'small'].map((p) => p.join()))
        expect(GEM[large ? 'large' : 'small'].every(([x, y]) => outlineOf(home, large)(x, y))).toBe(true)
      }
    }
  })

  test('broke away: a torn banner under a white bar, whatever the home', () => {
    for (const large of SIZES) {
      const banners = new Set(HOMES.map((home) => picture(look({ home, brokeAway: true }), large)))
      expect(banners.size).toBe(1)
    }
    expect(formOf(look({ brokeAway: true }))).toBe('banner')
    expect(at(look({ brokeAway: true }), 7, 1)).toBe('#f4f6ff')
    expect(at(look({ brokeAway: true }), 7, 15)).toBeUndefined()
    expect(at(look({ brokeAway: true }), 3, 1, false)).toBe('#f4f6ff')
    expect(at(look({ brokeAway: true }), 3, 7, false)).toBeUndefined()
  })

  test('gone: grey and cracked in one grey for every hue, with its shape and charge kept', () => {
    for (const large of SIZES) {
      const greys = Array.from({ length: CIV_HUES }, (_, hue) => picture(look({ hue, gone: true }), large))
      expect(new Set(greys).size).toBe(1)
      const pixels = shieldPixels(look({ gone: true, stars: true }), large)
      expect(pixels.filter((c) => c === VOID_HEX).length).toBeGreaterThan(2)
      const loud = pixels.filter((c) => {
        const n = c === undefined ? 0 : parseInt(c.slice(1), 16)
        const rgb = [n >> 16, (n >> 8) & 255, n & 255]
        return Math.max(...rgb) - Math.min(...rgb) > 20
      })
      expect(loud).toEqual([])
      expect(new Set(HOMES.map((home) => picture(look({ home, gone: true }), large))).size).toBe(HOMES.length)
    }
  })
})

describe('one shield per people', () => {
  interface Info { parent: number; stage: number; slot: number; flags: number; homeSys: number }
  const home = ((): { sys: number; slot: number; kind: HomeKind } => {
    for (let sys = 1; ; sys++) {
      const planet = specFor(SEED, sys).planets.find((p) => homeKindOf(p, false) === 'sea')
      if (planet !== undefined) {
        return { sys, slot: planet.index, kind: 'sea' }
      }
    }
  })()
  interface Gone { parent: number; slot: number; ice: boolean; stars: boolean; peak: number; homeSys: number }
  const goneOf = (over: Partial<Gone> = {}): Gone => ({ parent: -1, slot: home.slot, ice: false, stars: false, peak: 1, homeSys: home.sys, ...over })
  const rig = (live: Record<number, Info>, ended: Record<number, Gone> = {}, rows: Partial<WorldRow>[] = [], hue = 2): CivShields => {
    const civs = new Map(Object.entries(live).map(([id, info]) => [Number(id), { id: Number(id), ...info }]))
    const epitaphs = new Map(Object.entries(ended).map(([id, epitaph]) => [Number(id), { id: Number(id), ...epitaph }]))
    const book = { civs, epitaphs, homeSysOf: (info: { homeSys: number }) => info.homeSys } as unknown as CivShieldsDeps['book']
    const shields = new CivShields({ seed: SEED, book, hues: { hueOf: () => hue, patternOf: () => 1 } })
    shields.setWorlds(() => rows as WorldRow[])
    return shields
  }
  const born: Info = { parent: -1, stage: STAGE.settled, slot: home.slot, flags: 0, homeSys: home.sys }
  const row = { civ: 7, sysId: home.sys, slot: home.slot, bits: 0 }

  test('the same people has the same shield alive, reloaded and gone', () => {
    const alive = rig({ 7: born }).lookOf(7, false)
    expect(alive.home).toBe(home.kind)
    expect(rig({ 7: born }).lookOf(7, false)).toEqual(alive)
    expect(rig({ 7: { ...born, homeSys: -1 } }, {}, [row]).lookOf(7, false)).toEqual(alive)
    expect(rig({}, { 7: goneOf() }).lookOf(7, true)).toEqual({ ...alive, gone: true, pattern: 0 })
  })

  test('a gone people with no world record wears the exact kind of its birth world, however few stars it held', () => {
    for (const peak of [1, 12]) {
      const look = rig({}, { 7: goneOf({ peak }) }).lookOf(7, true)
      expect(look.home).toBe(home.kind)
      expect(look.brokeAway).toBe(false)
    }
  })

  test('a people under the ice wears the ice shield, alive or gone', () => {
    expect(rig({ 7: { ...born, flags: CIV_FLAG.ice } }).lookOf(7, false).home).toBe('ice')
    expect(rig({ 7: { ...born, homeSys: -1 } }, {}, [{ ...row, bits: WORLD_ROW_UNDER }]).lookOf(7, false).home).toBe('ice')
    expect(rig({}, { 7: goneOf({ ice: true }) }).lookOf(7, true).home).toBe('ice')
  })

  test('a gone people is drawn plain, whatever texture it wore or is handed after a reload', () => {
    expect(rig({ 7: born }).lookOf(7, false).pattern).toBe(1)
    expect(rig({}, { 7: goneOf() }).lookOf(7, true).pattern).toBe(0)
  })

  test('the gem comes with the stars, alive or gone, by one rule', () => {
    expect(rig({ 7: born }).lookOf(7, false).stars).toBe(false)
    expect(rig({ 7: { ...born, stage: STAGE.inward } }).lookOf(7, false).stars).toBe(false)
    expect(rig({ 7: { ...born, stage: STAGE.starfaring } }).lookOf(7, false).stars).toBe(true)
    expect(rig({}, { 7: goneOf({ stars: true, peak: 1 }) }).lookOf(7, true).stars).toBe(true)
    expect(rig({}, { 7: goneOf({ stars: false, peak: 12 }) }).lookOf(7, true).stars).toBe(false)
  })

  test('a breakaway flies the banner alive, and gone after a reload too', () => {
    const alive = rig({ 9: { parent: 7, stage: STAGE.starfaring, slot: -1, flags: 0, homeSys: home.sys } }).lookOf(9, false)
    expect(alive.brokeAway).toBe(true)
    expect(rig({}, { 9: goneOf({ parent: 7, slot: -1, stars: true }) }).lookOf(9, true)).toEqual({ ...alive, gone: true, pattern: 0 })
  })

  test('each look is drawn once, and a changed state draws only that shield', () => {
    const g = globalThis as { document?: unknown }
    const held = g.document
    let drawn = 0
    g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillStyle: '', fillRect: () => undefined }), toDataURL: () => `shield ${++drawn}` }) }
    try {
      const crowd = Array.from({ length: 20 }, (_, civ) => look({ charge: new ChargeBook(SEED).of(civ, null), brokeAway: true, hue: civ % CIV_HUES, pattern: 2 }))
      const first = crowd.map((l) => shieldUrl(l, true))
      expect(drawn).toBe(new Set(first).size)
      const before = drawn
      expect(crowd.map((l) => shieldUrl(l, true))).toEqual(first)
      expect(drawn).toBe(before)
      const after = crowd.map((l, k) => shieldUrl(k === 4 ? { ...l, gone: true } : l, true))
      expect(drawn).toBe(before + 1)
      expect(after.filter((url, k) => url !== first[k]).length).toBe(1)
    } finally {
      g.document = held
    }
  })
})
