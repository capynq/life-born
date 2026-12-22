import { describe, expect, test } from 'bun:test'
import { CivBook } from '../src/app/civBook'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { CivRoster } from '../src/app/civRoster'
import { CIV_MARK, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS } from '../src/features/civs/frame'
import { Camera } from '../src/render/camera'
import { WORLD_INK_BASE, WORLD_INK_HEX } from '../src/render/worldInk'
import { CIV_HUES, CIV_INK_HEX, edgeInk, fillInk, INK_BASE, lineInk, MAP_INK, routeInk, shadeInk, tintInk, washInk } from '../src/render/civInk'
import { HueBook, hueDistance } from '../src/render/civHues'
import { Framebuffer } from '../src/render/framebuffer'
import { PALETTE_ABGR, PALETTE_RGB, PALETTE_SIZE } from '../src/render/palette'
import { Territory, emptyScene, growStamps, INNER_SHARE, type CivScene } from '../src/render/territory'
import { pairOf } from '../src/render/territoryScene'
import { placeBanners, type BannerItem } from '../src/ui/civBanners'
import { civLine, civTipText } from '../src/ui/hud'
import { LIGHT_FLAG, STAGE, TP } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import type { FrameData } from '../src/worker/protocol'
import { lightTable } from './helpers/civLights'

interface Star {
  id: number
  sys: number
  x: number
  y: number
  kind?: number
}

function civRow(id: number, homeHost: number, capitalSys: number, lights: number, parent = -1, pattern = -1): number[] {
  const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  row[0] = id
  row[1] = parent
  row[2] = homeHost
  row[3] = 0
  row[4] = capitalSys
  row[6] = 4
  row[9] = lights
  row[13] = pattern
  return row
}

function lightRow(sys: number, host: number, civ: number, mark = false, links: number[] = []): number[] {
  const l = [...links, -1, -1, -1, -1].slice(0, 4)
  return [sys, host, civ, 1, 10, mark ? -1 : 0, mark ? CIV_MARK : 0, ...l, -1, 0, 0, 0, 0]
}

function frameOf(stars: readonly Star[], rows: number[][], lights: number[][], ships: number[][] = [], worldYear = 1e10): FrameData {
  return {
    count: stars.length,
    id: Int32Array.from(stars.map((s) => s.id)),
    sysId: Int32Array.from(stars.map((s) => s.sys)),
    kind: Uint8Array.from(stars.map((s) => s.kind ?? 2)),
    x: Float64Array.from(stars.map((s) => s.x)),
    y: Float64Array.from(stars.map((s) => s.y)),
    civRows: Float64Array.from(rows.flat()),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: lightTable(lights),
    civShips: Float64Array.from(ships.flat()),
    worldYear,
  } as unknown as FrameData
}

function viewOf(frame: FrameData): CivSceneInput['view'] {
  return { count: frame.count, kind: new Uint8Array(frame.count), x: frame.x, y: frame.y, radius: new Float32Array(frame.count), sysId: frame.sysId, id: frame.id }
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(200, 120)
  camera.x = 0
  camera.y = 0
  camera.zoom = zoom
  return camera
}

const STARS: Star[] = [
  { id: 10, sys: 100, x: -20, y: 0 },
  { id: 11, sys: 101, x: -14, y: 2 },
  { id: 12, sys: 102, x: 14, y: -2 },
  { id: 13, sys: 103, x: 20, y: 0 },
  { id: 14, sys: 104, x: 0, y: 12 },
]

describe('civ inks', () => {
  test('sit after the art palette, which colour searches still stop at; the globe inks keep their places', () => {
    expect(INK_BASE).toBe(PALETTE_SIZE)
    expect(CIV_INK_HEX.length).toBe(CIV_HUES * 3 + CIV_HUES * 4 + 10)
    expect(PALETTE_ABGR.length).toBe(PALETTE_SIZE + CIV_INK_HEX.length + WORLD_INK_HEX.length)
    expect(WORLD_INK_BASE).toBe(PALETTE_SIZE + CIV_INK_HEX.length)
    expect(PALETTE_ABGR.length).toBeLessThanOrEqual(256)
    expect(PALETTE_RGB.length).toBe(PALETTE_ABGR.length * 3)
    expect(new Set(CIV_INK_HEX).size).toBe(CIV_INK_HEX.length)
    expect(tintInk(0)).toBe(INK_BASE)
    expect(fillInk(0)).toBe(INK_BASE + CIV_HUES * 3)
    const lum = (i: number): number => PALETTE_RGB[i * 3] + PALETTE_RGB[i * 3 + 1] + PALETTE_RGB[i * 3 + 2]
    for (let hue = 0; hue < CIV_HUES; hue++) {
      expect(lum(tintInk(hue))).toBeLessThan(lum(shadeInk(hue)))
      expect(lum(shadeInk(hue))).toBeLessThan(lum(lineInk(hue)))
      expect(lum(washInk(hue))).toBeLessThan(lum(fillInk(hue)))
      expect(lum(fillInk(hue))).toBeLessThan(lum(edgeInk(hue)))
    }
  })

  test('every hue sits out of the stars\' band (red through yellow, 0 to 70 degrees, and the rose next to red); the globe inks stay muted, the map inks are bold; every two fills look apart', () => {
    const hsl = (ink: number): { deg: number; sat: number } => {
      const [r, g, b] = [PALETTE_RGB[ink * 3] / 255, PALETTE_RGB[ink * 3 + 1] / 255, PALETTE_RGB[ink * 3 + 2] / 255]
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const d = max - min
      const h = max === r ? (((g - b) / d) % 6) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60
      return { deg: (h + 360) % 360, sat: d / (1 - Math.abs(max + min - 1)) }
    }
    for (let hue = 0; hue < CIV_HUES; hue++) {
      for (const ink of [tintInk(hue), shadeInk(hue), lineInk(hue), fillInk(hue), washInk(hue), edgeInk(hue), routeInk(hue)]) {
        const deg = hsl(ink).deg
        expect(deg >= 95 && deg <= 335).toBe(true)
      }
      for (const ink of [tintInk(hue), shadeInk(hue), lineInk(hue)]) {
        expect(hsl(ink).sat).toBeLessThan(0.34)
      }
      expect(hsl(fillInk(hue)).sat).toBeGreaterThan(0.5)
      for (let other = hue + 1; other < CIV_HUES; other++) {
        expect(hueDistance(hue, other)).toBeGreaterThan(25)
      }
    }
  })
})

describe('hue book', () => {
  test('no two civs in view share a hue, and a hue sticks to its civ', () => {
    const book = new HueBook()
    book.assign([1, 2, 3], () => -1)
    const first = [1, 2, 3].map((c) => book.hueOf(c))
    expect(new Set(first).size).toBe(3)
    book.assign([2, 3, 4], () => -1)
    expect([2, 3].map((c) => book.hueOf(c))).toEqual(first.slice(1))
    expect(new Set([2, 3, 4].map((c) => book.hueOf(c))).size).toBe(3)
  })

  test('a newcomer avoids every held hue while one is free, and a breakaway avoids its parent', () => {
    const book = new HueBook()
    book.assign([1], () => -1)
    book.assign([2], () => -1)
    expect(book.hueOf(2)).not.toBe(book.hueOf(1))
    book.assign([3], (civ) => (civ === 3 ? 1 : -1))
    expect(book.hueOf(3)).not.toBe(book.hueOf(1))
  })

  test('two civs that met with one hue both keep it, and the meeting is counted', () => {
    const book = new HueBook()
    for (let civ = 0; civ < CIV_HUES; civ++) {
      book.assign([civ], () => -1)
    }
    book.assign([100], () => -1)
    const shared = book.hueOf(100)
    const older = [...Array(CIV_HUES).keys()].find((civ) => book.hueOf(civ) === shared)!
    const before = book.overflows
    book.assign([older, 100], () => -1)
    expect(book.hueOf(older)).toBe(shared)
    expect(book.hueOf(100)).toBe(shared)
    expect(book.overflows).toBe(before + 1)
    expect(book.changes).toBe(0)
  })

  test('past the hue count a newcomer repeats a hue from another galaxy, not one its galaxy-mates wear', () => {
    const book = new HueBook()
    const civs = [...Array(CIV_HUES).keys()]
    book.assign(civs, () => -1)
    const mates = civs.slice(0, CIV_HUES / 2)
    book.assign([...civs, 100], () => -1, () => 0, (civ) => (civ === 100 ? mates : []))
    expect(mates.map((c) => book.hueOf(c))).not.toContain(book.hueOf(100))
  })

  test('past the hue count a hue repeats and is counted', () => {
    const book = new HueBook()
    const civs = [...Array(CIV_HUES + 2).keys()]
    book.assign(civs, () => -1)
    expect(book.overflows).toBe(2)
    expect(new Set(civs.slice(0, CIV_HUES).map((c) => book.hueOf(c))).size).toBe(CIV_HUES)
    book.release(0)
    expect(book.hueOf(0)).toBe(-1)
  })
})

interface StampSpec {
  x: number
  y: number
  civ: number
  hue: number
  r?: number
  team?: number
  ended?: boolean
}

function sceneWith(stamps: StampSpec[]): CivScene {
  const scene = emptyScene()
  const s = growStamps(scene.stamps, stamps.length)
  stamps.forEach((p, k) => {
    s.x[k] = p.x
    s.y[k] = p.y
    s.r[k] = p.r ?? 8
    s.group[k] = p.civ
    s.team[k] = p.team ?? p.civ
    s.fill[k] = fillInk(p.hue)
    s.wash[k] = washInk(p.hue)
    s.edge[k] = edgeInk(p.hue)
    s.alpha[k] = 1
    s.ended[k] = p.ended === true ? 1 : 0
  })
  s.n = stamps.length
  scene.stamps = s
  return scene
}

function inksAt(fb: Framebuffer, ink: number): [number, number][] {
  const out: [number, number][] = []
  fb.pixels.forEach((p, i) => {
    if (p === ink) {
      out.push([i % fb.width, Math.floor(i / fb.width)])
    }
  })
  return out
}

describe('territory', () => {
  test('an empty scene writes no pixel', () => {
    const fb = new Framebuffer(40, 30)
    new Territory().draw(fb, sceneWith([]))
    expect(fb.pixels.every((p) => p === 0)).toBe(true)
  })

  test('a lone light is a half-tone region inside a one-pixel border in its hue', () => {
    const fb = new Framebuffer(40, 30)
    new Territory().draw(fb, sceneWith([{ x: 20, y: 15, civ: 1, hue: 3, r: 10 }]))
    const inner = 10 * INNER_SHARE
    const fill = inksAt(fb, fillInk(3))
    const edge = inksAt(fb, edgeInk(3))
    expect(fill.length).toBeGreaterThan(Math.PI * inner * inner * 0.3)
    expect(fill.length).toBeLessThan(Math.PI * inner * inner * 0.6)
    expect(edge.length).toBeGreaterThan(2 * Math.PI * inner * 0.8)
    for (const [x, y] of [...fill, ...edge]) {
      expect(Math.hypot(x + 0.5 - 20, y + 0.5 - 15)).toBeLessThan(inner + 1)
    }
    const right = Math.max(...edge.map(([x]) => x))
    expect(Math.abs(right + 0.5 - 20 - inner)).toBeLessThan(1.5)
  })

  test('two near lights of one civ merge into one region; far ones stay apart', () => {
    const near = new Framebuffer(60, 30)
    new Territory().draw(near, sceneWith([{ x: 22, y: 15, civ: 1, hue: 2, r: 12 }, { x: 34, y: 15, civ: 1, hue: 2, r: 12 }]))
    const between = (fb: Framebuffer): number => [...fb.pixels.slice(15 * 60 + 27, 15 * 60 + 30)].filter((p) => p !== 0).length
    expect(between(near)).toBeGreaterThan(0)
    expect(inksAt(near, edgeInk(2)).some(([x, y]) => x === 28 && (y === 15 || y === 14))).toBe(false)
    const far = new Framebuffer(60, 30)
    new Territory().draw(far, sceneWith([{ x: 8, y: 15, civ: 1, hue: 2, r: 12 }, { x: 52, y: 15, civ: 1, hue: 2, r: 12 }]))
    expect(between(far)).toBe(0)
  })

  test('a border line is drawn only between two civs that chose a border, steady and pale; neighbours with no such relation, and a breakaway and its parent, meet on their plain edges', () => {
    const cluster = (cx: number, civ: number, hue: number, team?: number): StampSpec[] =>
      [-6, -3, 0, 3, 6].flatMap((dy) => [-3, 0, 3].map((dx) => ({ x: cx + dx, y: 15 + dy, civ, hue, r: 9, team })))
    const plain = new Framebuffer(50, 30)
    new Territory().draw(plain, sceneWith([...cluster(17, 1, 0), ...cluster(33, 2, 4)]))
    expect(inksAt(plain, MAP_INK.hatch).length).toBe(0)
    expect(inksAt(plain, MAP_INK.front).length).toBe(0)
    expect(inksAt(plain, edgeInk(0)).some(([x]) => x > 20 && x < 30)).toBe(true)
    const bordered = sceneWith([...cluster(17, 1, 0), ...cluster(33, 2, 4)])
    bordered.borders = new Set([pairOf(2, 1)])
    const fb = new Framebuffer(50, 30)
    new Territory().draw(fb, bordered)
    const line = inksAt(fb, MAP_INK.hatch)
    expect(line.length).toBeGreaterThan(4)
    expect(line.every(([x]) => x > 18 && x < 32)).toBe(true)
    expect(inksAt(fb, MAP_INK.front).length).toBe(0)
    const later = new Framebuffer(50, 30)
    new Territory().draw(later, { ...bordered, at: 7.3 })
    expect([...later.pixels]).toEqual([...fb.pixels])
    const other = sceneWith([...cluster(17, 1, 0), ...cluster(33, 2, 4)])
    other.borders = new Set([pairOf(1, 3)])
    const none = new Framebuffer(50, 30)
    new Territory().draw(none, other)
    expect(inksAt(none, MAP_INK.hatch).length).toBe(0)
    const kin = sceneWith([...cluster(17, 1, 0), ...cluster(33, 2, 4, 1)])
    kin.borders = new Set([pairOf(1, 2)])
    const team = new Framebuffer(50, 30)
    new Territory().draw(team, kin)
    expect(inksAt(team, MAP_INK.hatch).length).toBe(0)
  })

  test('where civs mix with no clear lead the ground is shared: stripes of both civs at galaxy zoom, grey under the pips closer in; a civ\'s clear lead stays its own', () => {
    const mixed = [0, 1, 2, 3, 4, 5].map((k) => ({ x: 22 + 3 * k, y: 15 + (k % 2) * 2, civ: 1 + (k % 2), hue: k % 2 === 0 ? 0 : 4, r: 9 }))
    const striped = new Framebuffer(60, 30)
    new Territory().draw(striped, sceneWith(mixed))
    expect(inksAt(striped, fillInk(0)).filter(([x]) => x > 26 && x < 33).length).toBeGreaterThan(3)
    expect(inksAt(striped, fillInk(4)).filter(([x]) => x > 26 && x < 33).length).toBeGreaterThan(3)
    expect([...inksAt(striped, edgeInk(0)), ...inksAt(striped, edgeInk(4))].filter(([x]) => x > 26 && x < 33).length).toBe(0)
    const fb = new Framebuffer(60, 30)
    const grey = sceneWith(mixed)
    grey.stripes = false
    new Territory().draw(fb, grey)
    const shared = inksAt(fb, MAP_INK.shared)
    expect(shared.length).toBeGreaterThan(10)
    expect(shared.some(([x]) => x > 26 && x < 33)).toBe(true)
    expect(inksAt(fb, fillInk(0)).filter(([x]) => x > 26 && x < 33).length).toBe(0)
    expect(inksAt(fb, fillInk(4)).filter(([x]) => x > 26 && x < 33).length).toBe(0)
    expect(inksAt(fb, MAP_INK.sharedEdge).length).toBeGreaterThan(10)
    const lead = new Framebuffer(60, 30)
    const held = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: 22 + 2 * (k % 4), y: 13 + 3 * Math.floor(k / 4), civ: 1, hue: 0, r: 9 }))
    new Territory().draw(lead, sceneWith([...held, { x: 25, y: 15, civ: 2, hue: 4, r: 9 }]))
    expect(inksAt(lead, fillInk(0)).some(([x, y]) => x > 23 && x < 27 && y > 12 && y < 18)).toBe(true)
  })

  test('the cells sit on a lattice fixed in the world: the same lights seen from a shifted camera draw the same shape, shifted', () => {
    const draw = (shift: number): Uint8Array => {
      const fb = new Framebuffer(60, 30)
      const scene = sceneWith(Array.from({ length: 40 }, (_, k) => ({ x: 12 + 0.9 * k + shift, y: 15 + 6 * Math.sin(k), civ: 1 + (k % 3), hue: (k % 3) * 2, r: 9 })))
      scene.pose.x = -shift
      new Territory().draw(fb, scene)
      return fb.pixels
    }
    const a = draw(0)
    const b = draw(2)
    expect(inksAt({ pixels: draw(0.4), width: 60 } as Framebuffer, MAP_INK.sharedEdge).length).toBeGreaterThan(20)
    let same = 0
    let all = 0
    for (let y = 0; y < 30; y++) {
      for (let x = 0; x < 50; x++) {
        all++
        same += a[y * 60 + x] === b[y * 60 + x + 2] ? 1 : 0
      }
    }
    expect(same / all).toBeGreaterThan(0.97)
  })

  test('in the default view at galaxy zoom shared ground draws nothing, while ground a civ clearly holds keeps its fill and border', () => {
    const mixed = [0, 1, 2, 3, 4, 5].map((k) => ({ x: 22 + 3 * k, y: 15 + (k % 2) * 2, civ: 1 + (k % 2), hue: k % 2 === 0 ? 0 : 4, r: 9 }))
    const held = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ x: 48 + 2 * (k % 4), y: 12 + 3 * Math.floor(k / 4), civ: 3, hue: 2, r: 9 }))
    const fb = new Framebuffer(70, 30)
    const scene = sceneWith([...mixed, ...held])
    scene.quiet = true
    scene.stripes = false
    new Territory().draw(fb, scene)
    expect(inksAt(fb, MAP_INK.shared).length + inksAt(fb, MAP_INK.sharedEdge).length).toBe(0)
    expect(inksAt(fb, fillInk(0)).filter(([x]) => x > 26 && x < 33).length).toBe(0)
    expect(inksAt(fb, fillInk(2)).length).toBeGreaterThan(10)
    expect(inksAt(fb, edgeInk(2)).length).toBeGreaterThan(10)
  })

  test('a sub-pixel pan moves the drawn ground with the world: stripes, cells and dither stay put', () => {
    const lights = Array.from({ length: 40 }, (_, k) => ({ x: 12 + 0.9 * k, y: 15 + 6 * Math.sin(k), civ: 1 + (k % 3), hue: (k % 3) * 2, r: 9 }))
    const draw = (pan: number): Uint8Array => {
      const fb = new Framebuffer(60, 30)
      const scene = sceneWith(lights.map((l) => ({ ...l, x: l.x - pan })))
      scene.pose.x = pan
      new Territory().draw(fb, scene)
      return fb.pixels
    }
    const a = draw(0)
    const b = draw(0.3)
    const c = draw(1)
    expect([...a].every((v, i) => v === b[i])).toBe(true)
    let same = 0
    for (let y = 0; y < 30; y++) {
      for (let x = 1; x < 60; x++) {
        same += a[y * 60 + x] === c[y * 60 + x - 1] ? 1 : 0
      }
    }
    expect(same / (30 * 59)).toBeGreaterThan(0.99)
  })

  test('where settled ground ends a dark line runs outside its edge', () => {
    const fb = new Framebuffer(40, 30)
    fb.pixels.fill(30)
    new Territory().draw(fb, sceneWith([{ x: 20, y: 15, civ: 1, hue: 3, r: 10 }]))
    const right = Math.max(...inksAt(fb, edgeInk(3)).map(([x]) => x))
    expect(fb.pixels[15 * 40 + right + 1]).toBe(0)
  })

  test('a tick whose stamps stayed put replays the last settle pixel for pixel; a stamp that moved settles again', () => {
    const stamps = [{ x: 20, y: 15, civ: 1, hue: 0, r: 12 }, { x: 31, y: 15, civ: 2, hue: 4, r: 12 }]
    const fresh = (scene: CivScene): Uint8Array => {
      const fb = new Framebuffer(50, 30)
      new Territory().draw(fb, scene)
      return fb.pixels
    }
    const kept = new Territory()
    const a = sceneWith(stamps)
    a.borders = new Set([pairOf(1, 2)])
    kept.draw(new Framebuffer(50, 30), a)
    const again = new Framebuffer(50, 30)
    const nudged = sceneWith(stamps.map((p) => ({ ...p, x: p.x + 0.3 })))
    nudged.borders = a.borders
    kept.draw(again, nudged)
    expect([...again.pixels]).toEqual([...fresh(a)])
    const moved = sceneWith(stamps.map((p) => ({ ...p, x: p.x + 3 })))
    const after = new Framebuffer(50, 30)
    kept.draw(after, moved)
    expect([...after.pixels]).toEqual([...fresh(moved)])
  })

  test('while the camera holds still a settle stands for the stale time, then the new lights show', () => {
    const kept = new Territory()
    const one = sceneWith([{ x: 15, y: 15, civ: 1, hue: 0, r: 10 }])
    one.stale = 0.25
    one.at = 1
    kept.draw(new Framebuffer(50, 30), one)
    const two = sceneWith([{ x: 15, y: 15, civ: 1, hue: 0, r: 10 }, { x: 38, y: 15, civ: 2, hue: 4, r: 10 }])
    two.stale = 0.25
    two.at = 1.1
    const soon = new Framebuffer(50, 30)
    kept.draw(soon, two)
    expect(inksAt(soon, fillInk(4)).length).toBe(0)
    two.at = 1.4
    const later = new Framebuffer(50, 30)
    kept.draw(later, two)
    expect(inksAt(later, fillInk(4)).length).toBeGreaterThan(0)
  })

  test('an ended civ is a dotted grey outline over a sparse grey fill', () => {
    const fb = new Framebuffer(40, 30)
    new Territory().draw(fb, sceneWith([{ x: 20, y: 15, civ: -1007, hue: 0, ended: true }]))
    const edge = inksAt(fb, MAP_INK.endedEdge)
    expect(edge.length).toBeGreaterThan(6)
    expect(edge.every(([x, y]) => (x + y) % 2 === 0)).toBe(true)
    expect(inksAt(fb, fillInk(0)).length).toBe(0)
  })

  test('the civilisations view washes the empty pixels of a region and leaves bodies alone', () => {
    const fb = new Framebuffer(40, 30)
    fb.pixels[15 * 40 + 21] = 24
    const scene = sceneWith([{ x: 20, y: 15, civ: 1, hue: 5, r: 10 }])
    scene.view = true
    new Territory().draw(fb, scene)
    expect(inksAt(fb, washInk(5)).length).toBeGreaterThan(10)
    expect(fb.pixels[15 * 40 + 21] === 24 || fb.pixels[15 * 40 + 21] === fillInk(5)).toBe(true)
  })

  test('a probe mark is a diamond, a ring a ring, a crown five gold pixels wide above its star', () => {
    const fb = new Framebuffer(40, 30)
    const scene = sceneWith([])
    scene.diamonds.push(10, 10, 3, lineInk(2), 1, 0, 1)
    scene.rings.push(30, 15, 4, lineInk(5), 1)
    scene.crowns.push(20, 25, 1)
    new Territory().draw(fb, scene)
    const diamond = inksAt(fb, lineInk(2))
    expect(diamond.length).toBe(12)
    expect(diamond.every(([x, y]) => Math.abs(x - 10) + Math.abs(y - 10) === 3)).toBe(true)
    const ring = inksAt(fb, lineInk(5))
    expect(ring.some(([x, y]) => Math.abs(x - 30) + Math.abs(y - 15) > 4)).toBe(true)
    const crown = [...inksAt(fb, MAP_INK.crown), ...inksAt(fb, MAP_INK.crownDark)]
    expect(Math.min(...crown.map(([x]) => x))).toBe(18)
    expect(Math.max(...crown.map(([x]) => x))).toBe(22)
    expect(Math.max(...crown.map(([, y]) => y))).toBe(22)
  })
})

describe('civ book', () => {
  test('lights name systems; a system the frame lost is skipped; the first read only primes', () => {
    const book = new CivBook()
    const frame = frameOf(STARS, [civRow(1, 10, 100, 2)], [lightRow(100, 10, 1), lightRow(101, 11, 1), lightRow(999, 99, 1)])
    expect(book.read(frame)).toBe(true)
    expect(book.read(frame)).toBe(false)
    expect(book.count).toBe(3)
    expect(book.indexOfRow(0)).toBe(0)
    expect(book.indexOfRow(2)).toBe(-1)
    expect(book.added.length).toBe(0)
    book.read(frameOf(STARS, [civRow(1, 10, 100, 2)], [lightRow(100, 10, 1), lightRow(102, 12, 1), lightRow(103, 13, 2, true)]))
    expect(book.added).toEqual([{ sys: 102, civ: 1, mark: false }, { sys: 103, civ: 2, mark: true }])
    expect(book.removed.map((c) => c.sys).sort()).toEqual([101, 999])
    expect(book.homeSysOf(book.civs.get(1)!)).toBe(100)
  })

  test('a rogue planet that keeps its origin system id does not stand in for the host star', () => {
    const book = new CivBook()
    const stars = [...STARS, { id: 50, sys: 100, x: 90, y: 90, kind: 1 }]
    book.read(frameOf(stars, [civRow(1, 10, 100, 1)], [lightRow(100, 10, 1)]))
    expect(book.indexOfRow(0)).toBe(0)
  })

  test('a seat host the frame showed with no system is looked up again, not lost for good', () => {
    const book = new CivBook()
    const row = civRow(1, 10, 103, 1)
    row[19] = 10
    row[20] = 2
    const blind = STARS.map((s) => (s.id === 10 ? { ...s, sys: -1 } : s))
    book.read(frameOf(blind, [row], [lightRow(103, 13, 1)]))
    expect(book.capitalSysOf(book.civs.get(1)!)).toBe(103)
    for (let k = 0; k < 40; k++) {
      book.read(frameOf(STARS, [row], [lightRow(103, 13, 1)]))
    }
    expect(book.capitalSysOf(book.civs.get(1)!)).toBe(100)
  })
})

describe('civ layer', () => {
  const input = (frame: FrameData, camera: Camera, at = 10): CivSceneInput => ({ view: viewOf(frame), camera, at, far: 0, system: 0, selected: -1 })
  const groups = (scene: CivScene): number[] => [...new Set([...scene.stamps.group.slice(0, scene.stamps.n)])]

  test('no civ: no scene, so the map is untouched', () => {
    const layer = new CivLayer()
    const frame = frameOf(STARS, [], [])
    layer.observe(frame, 0)
    expect(layer.scene(input(frame, cameraAt(3)))).toBeNull()
    expect(layer.anchors.length).toBe(0)
  })

  test('two civs in view wear two hues and one region each, with a crown and an anchor on each capital', () => {
    const layer = new CivLayer()
    const frame = frameOf(STARS, [civRow(1, 10, 100, 2), civRow(2, 13, 103, 2), civRow(3, 77, 777, 1)], [lightRow(100, 10, 1), lightRow(101, 11, 1), lightRow(102, 12, 2), lightRow(103, 13, 2), lightRow(777, 77, 3), lightRow(104, 14, 2, true)])
    layer.observe(frame, 0)
    const scene = layer.scene(input(frame, cameraAt(3)))!
    expect(groups(scene).sort()).toEqual([1, 2])
    expect(layer.hues.hueOf(1)).not.toBe(layer.hues.hueOf(2))
    expect(scene.crowns.length / 3).toBe(2)
    expect(layer.anchors.map((a) => a.civ).sort()).toEqual([1, 2])
    expect(scene.diamonds.length / 7).toBe(1)
    expect(layer.seen).toBe(true)
    expect(layer.tally()).toEqual({ live: 3, starfaring: 3, lights: 5, ended: 0 })
  })

  test('a one-star civ keeps a region of a few pixels even far out', () => {
    const layer = new CivLayer()
    const frame = frameOf(STARS, [civRow(1, 10, 100, 1)], [lightRow(100, 10, 1)])
    layer.observe(frame, 0)
    const scene = layer.scene({ ...input(frame, cameraAt(0.05)), far: 1 })!
    expect(scene.stamps.n).toBe(1)
    expect(scene.stamps.r[0] * INNER_SHARE).toBeGreaterThanOrEqual(3)
  })

  test('routes follow the trade links of the light rows; probes show only close in', () => {
    const layer = new CivLayer()
    const frame = frameOf(STARS, [civRow(1, 10, 100, 2)], [lightRow(100, 10, 1, false, [101]), lightRow(101, 11, 1, false, [100]), lightRow(104, 14, 1, true)])
    layer.observe(frame, 0)
    const near = layer.scene(input(frame, cameraAt(3)))!
    expect(near.lines.length / 7).toBe(1)
    expect(near.diamonds.length / 7).toBe(1)
    const map = layer.scene({ ...input(frame, cameraAt(3), 11), far: 0.4 })!
    expect(map.lines.length / 7).toBe(1)
    expect(map.diamonds.length).toBe(0)
    const far = layer.scene({ ...input(frame, cameraAt(3), 12), far: 1 })!
    expect(far.lines.length).toBe(0)
  })

  test('a ship flies along its route at map zoom and not far out', () => {
    const layer = new CivLayer()
    const ships = [[1, 100, 104, 0, 2e10, 0].slice(0, CIV_SHIP_COLUMNS)]
    const frame = frameOf(STARS, [civRow(1, 10, 100, 1)], [lightRow(100, 10, 1)], ships, 1e10)
    layer.observe(frame, 0)
    expect(layer.scene(input(frame, cameraAt(3)))!.ships.length).toBeGreaterThan(0)
    expect(layer.scene({ ...input(frame, cameraAt(3), 11), far: 1 })!.ships.length).toBe(0)
  })

  test('at system zoom the capital world carries a double ring and a crown, and is labelled', () => {
    const layer = new CivLayer()
    const row = civRow(1, 10, 100, 1)
    row[19] = 10
    row[20] = 2
    const frame = frameOf(STARS, [row], [lightRow(100, 10, 1)])
    layer.observe(frame, 0)
    const scene = layer.scene({ ...input(frame, cameraAt(3)), system: 1, worldAt: () => ({ x: 50, y: 40 }) })!
    expect(scene.rings.length / 5).toBeGreaterThanOrEqual(2)
    expect(layer.worlds.some((w) => w.role === 'capital' && w.civ === 1)).toBe(true)
  })

  test('a seat world on a star the civ has not settled holds the crown and the anchor, not the light the model calls capital', () => {
    const layer = new CivLayer()
    const row = civRow(1, 10, 103, 1)
    row[19] = 10
    row[20] = 2
    const light = lightRow(103, 13, 1)
    light[6] = LIGHT_FLAG.capital
    const frame = frameOf(STARS, [row], [light])
    layer.observe(frame, 0)
    const scene = layer.scene(input(frame, cameraAt(3)))!
    expect(layer.anchors.map((a) => [a.civ, a.x, a.y])).toEqual([[1, 40, 60]])
    expect([scene.crowns[0], scene.crowns[1]]).toEqual([40, 60])
  })

  test('a world whose slot is gone (worldAt null) takes no ring and no label', () => {
    const layer = new CivLayer()
    const row = civRow(1, 10, 100, 1)
    row[19] = 10
    row[20] = 2
    const frame = frameOf(STARS, [row], [lightRow(100, 10, 1)])
    layer.observe(frame, 0)
    const scene = layer.scene({ ...input(frame, cameraAt(3)), system: 1, worldAt: () => null })!
    expect(scene.rings.length).toBe(0)
    expect(layer.worlds.length).toBe(0)
  })

  test('a settled light pulses once the book is primed; an ended civ leaves a fading outline', () => {
    const layer = new CivLayer()
    layer.observe(frameOf(STARS, [civRow(1, 10, 100, 1)], [lightRow(100, 10, 1)]), 0)
    layer.observe(frameOf(STARS, [civRow(1, 10, 100, 2)], [lightRow(100, 10, 1), lightRow(101, 11, 1)]), 1)
    expect(layer.fx.pulses.map((p) => [p.sys, p.kind])).toEqual([[101, 'settle']])
    const ended = frameOf(STARS, [], [])
    ;(ended as { civEpitaphs: Float64Array }).civEpitaphs = Float64Array.from([1, 100, 0, 1, 1, 2, -1, 1, 0, 1])
    layer.observe(ended, 2)
    expect(layer.fx.embers.map((e) => e.sys).sort()).toEqual([100, 101])
    const scene = layer.scene(input(ended, cameraAt(3), 2.5))!
    expect(scene.stamps.n).toBe(2)
    expect(scene.stamps.ended[0]).toBe(1)
    const early = scene.stamps.alpha[0]
    const later = layer.scene(input(ended, cameraAt(3), 9))!
    expect(later.stamps.alpha[0]).toBeLessThan(early)
  })
})

describe('hud tally', () => {
  test('reads as a count with a hover of starfaring, settled and ended', () => {
    expect(civLine(3)).toBe('Civilisations 3')
    expect(civTipText(1, 1, 0)).toBe('1 starfaring · 1 light settled · 0 ended')
    expect(civTipText(2, 40, 1)).toBe('2 starfaring · 40 lights settled · 1 ended')
  })
})


describe('civ roster', () => {
  const read = (book: CivBook, rows: number[][], lights: number[][]): FrameData => {
    const frame = frameOf(STARS, rows, lights)
    book.read(frame)
    return frame
  }

  test('the first read only primes; a newcomer slides in with news, rows run biggest first', () => {
    const book = new CivBook()
    const roster = new CivRoster(7)
    read(book, [civRow(1, 10, 100, 1)], [lightRow(100, 10, 1)])
    roster.observe(book, 0, 1e10)
    expect(roster.news).toBeNull()
    expect(roster.statusOf(1, book.civs.get(1), 0)).toBe('none')
    read(book, [civRow(1, 10, 100, 1), civRow(2, 13, 103, 2)], [lightRow(100, 10, 1), lightRow(102, 12, 2), lightRow(103, 13, 2)])
    roster.observe(book, 1, 1.1e10)
    expect(roster.news?.title).toBe('A new civilisation')
    expect(roster.news?.civ).toBe(2)
    expect(roster.rows(book, 1).map((r) => r.civ)).toEqual([2, 1])
    expect(roster.statusOf(2, book.civs.get(2), 1)).toBe('new')
  })

  test('a stage change is news; an open brink outranks any pattern; an ended civ moves to the end with its peak', () => {
    const book = new CivBook()
    const roster = new CivRoster(7)
    read(book, [civRow(1, 10, 100, 2), civRow(2, 13, 103, 1)], [lightRow(100, 10, 1), lightRow(101, 11, 1), lightRow(103, 13, 2)])
    roster.observe(book, 0, 1e10)
    const inward = civRow(1, 10, 100, 2, -1, PATTERN.darkAge)
    inward[6] = STAGE.inward
    inward[11] = (1 << TP.brink) | (1 << (TP.brink + 8))
    read(book, [inward, civRow(2, 13, 103, 1)], [lightRow(100, 10, 1), lightRow(101, 11, 1), lightRow(103, 13, 2)])
    roster.observe(book, 1, 1.1e10)
    expect(roster.statusOf(1, book.civs.get(1), 30)).toBe('brink')
    const ended = frameOf(STARS, [civRow(2, 13, 103, 1)], [lightRow(103, 13, 2)])
    ;(ended as { civEpitaphs: Float64Array }).civEpitaphs = Float64Array.from([1, 100, 0, 1, 1, 9, -1, 1, 0, 1])
    book.read(ended)
    roster.observe(book, 2, 1.2e10)
    const rows = roster.rows(book, 2)
    expect(rows.map((r) => [r.civ, r.ended])).toEqual([[2, false], [1, true]])
    expect(rows[1].peak).toBe(9)
  })
})

describe('civ banners', () => {
  const item = (key: string, x: number, size: number): BannerItem => ({ key, civ: -1, edge: Number.NaN, x, y: 100, name: 'Name', hue: '#fff', emblem: '', icon: '', count: '3★', warn: false, ended: false, size, small: false })

  test('the biggest civ takes the spot above its capital; a neighbour moves aside; past the cap or with no room a banner drops', () => {
    const placed = placeBanners([item('small', 105, 2), item('big', 100, 9)], [], 400, 300, 5)
    expect(placed[0].item.key).toBe('big')
    expect(placed[0].box.y + placed[0].box.h).toBeLessThan(100)
    expect(placed[1].box.y === placed[0].box.y).toBe(false)
    expect(placeBanners([item('a', 100, 2), item('b', 300, 1)], [], 400, 300, 1).map((p) => p.item.key)).toEqual(['a'])
    expect(placeBanners([item('a', 100, 2)], [{ x: 0, y: 0, w: 400, h: 300 }], 400, 300, 5)).toEqual([])
    const [free] = placeBanners([item('a', 100, 2)], [], 400, 300, 5)
    const [moved] = placeBanners([item('a', 100, 2)], [], 400, 300, 5, [free.box])
    expect(moved.box).not.toEqual(free.box)
    expect(placeBanners([item('a', 100, 2)], [], 400, 300, 5, [{ x: 0, y: 0, w: 400, h: 300 }])).toEqual([free])
  })

  test('an off-screen capital\'s banner sits inside the screen at its edge, and slides along the edge to keep clear', () => {
    const edge = (key: string, y: number): BannerItem => ({ ...item(key, 398, 5), y, edge: 0 })
    const placed = placeBanners([edge('a', 150), edge('b', 152)], [], 400, 300, 5)
    expect(placed.length).toBe(2)
    for (const p of placed) {
      expect(p.box.x + p.box.w).toBeLessThanOrEqual(400)
      expect(p.box.x + p.box.w).toBeGreaterThan(390)
    }
    expect(Math.abs(placed[0].box.y - placed[1].box.y)).toBeGreaterThanOrEqual(placed[0].box.h)
  })
})
