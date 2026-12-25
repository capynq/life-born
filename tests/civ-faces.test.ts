import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { CivFaces, type CivFacesDeps } from '../src/app/civFaces'
import { CivShields } from '../src/app/civShields'
import { CivPage, type CivPageDeps } from '../src/app/civWiring'
import { CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { PALETTE_ABGR } from '../src/render/palette'
import { Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { STAGE } from '../src/systems/civ/config'
import { keyOf } from '../src/app/people/view/peopleKeys'
import { PeopleCard } from '../src/ui/people/peopleCard'
import type { PeopleCardView } from '../src/ui/people/peopleCard.types'
import { KEY_TEXT } from '../src/ui/people/keyText'
import { CivPortrait } from '../src/ui/civPortrait'
import type { CivTabView } from '../src/ui/civTab'
import { sculpt, viewOf } from '../src/ui/faces/bake'
import { BODIES } from '../src/ui/faces/bodies'
import { FACE_FRAMES, FACE_H, FACE_LOOP, FACE_W, FACES_KEPT, GONE_GREYS, type FaceFrame } from '../src/ui/faces/faces.constants'
import { frameAt } from '../src/ui/faces/faceLoop'
import { faceKey, FaceStudio } from '../src/ui/faces/faceStudio'
import { FaceKit, type FaceLook } from '../src/ui/faces/kit'
import { COATS } from '../src/ui/faces/traits.constants'
import { setMotionSetting } from '../src/ui/motion'
import { NOD_TEXT, type NodKey } from '../src/ui/nodText'
import { ChargeBook } from '../src/ui/shieldCharge'
import { EVERY_CHARGE, type HomeKind } from '../src/ui/shieldCharges.constants'
import type { TipLayer } from '../src/ui/tooltip'
import type { FrameData } from '../src/worker/protocol'
import { lightTable } from './helpers/civLights'
import { StubElement, withStubDom } from './helpers/stubDom'

const NODS = Object.keys(NOD_TEXT) as NodKey[]
const DRAWN = [...EVERY_CHARGE, ...NODS]
const STAGES = [STAGE.rising, STAGE.settled, STAGE.worldwide, STAGE.spacefaring, STAGE.starfaring, STAGE.inward]
const PIXELS = FACE_W * FACE_H
const look = (over: Partial<FaceLook> = {}): FaceLook => ({ seed: 3, civ: 7, charge: 'stag', turn: 0, home: 'land', brokeAway: false, stage: STAGE.starfaring, hue: 2, gone: false, ...over })

function draw(l: FaceLook, frame: FaceFrame = 'rest'): Uint8Array {
  const steps = sculpt(l, frame, viewOf(l))
  for (;;) {
    const step = steps.next()
    if (step.done === true) {
      return step.value
    }
  }
}

const apart = (a: Uint8Array, b: Uint8Array): number => a.reduce((n, ink, i) => n + (ink === b[i] ? 0 : 1), 0)

/* The body, face and colours of a people, without its clothes and what is behind it. */
function bodyOf(l: FaceLook): string {
  const kit = new FaceKit(new Rng(l.civ), l, 0)
  BODIES[l.charge](kit)
  return JSON.stringify([kit.skin, kit.at, kit.shoulders, kit.eyes, kit.parts.map((p) => [p.solids, p.skin.ramp])])
}

/* The peoples of three played saves: where each came from in id order (sea, land, ice, desert, or b for a breakaway), and who lives. */
interface Peoples {
  seed: number
  origins: string
  living: number[]
}
const SAVES = JSON.parse(readFileSync(new URL('./fixtures/civ-origins.json', import.meta.url), 'utf8')) as Record<string, Peoples>
const KIND: Record<string, HomeKind | null> = { s: 'sea', l: 'land', i: 'ice', d: 'desert', b: null }

function facesOf({ seed, origins }: Peoples, told: (civ: number) => boolean = () => true, hueOf: (civ: number) => number = (civ) => civ % 8): CivFaces {
  const book = new ChargeBook(seed)
  const knownOrigin = (civ: number): HomeKind | null | undefined => (civ < origins.length && told(civ) ? KIND[origins[civ]] : undefined)
  const shields: CivFacesDeps['shields'] = {
    knownOrigin,
    lookOf: (civ, gone) => {
      const origin = knownOrigin(civ) ?? null
      return { home: origin ?? 'land', charge: book.of(civ, origin), hue: hueOf(civ), pattern: 0, stars: true, brokeAway: origin === null, gone }
    },
  }
  return new CivFaces({ seed, book: { civs: new Map() }, shields })
}

afterEach(() => setMotionSetting('auto'))

describe('who looks like what', () => {
  test('a face is the same when later peoples appear, whatever is asked first, and after a reload', () => {
    for (const peoples of Object.values(SAVES)) {
      const last = peoples.origins.length - 1
      const whole = facesOf(peoples)
      const backwards = Array.from({ length: last + 1 }, (_, i) => whole.lookOf(last - i, false)).reverse()
      let known = 0
      const growing = facesOf(peoples, (civ) => civ <= known)
      for (known = 0; known <= last; known++) {
        expect(growing.lookOf(known, false)).toEqual(backwards[known])
        expect(growing.lookOf(0, false)).toEqual(backwards[0])
      }
    }
  })

  test('no look at all while the origin of the people or of one before it, or the map colour, is unknown', () => {
    const peoples = SAVES.late
    let told = 4
    let hue = -1
    const faces = facesOf(peoples, (civ) => civ !== told, () => hue)
    expect(faces.lookOf(4, false)).toBeNull()
    expect(faces.lookOf(9, false)).toBeNull()
    told = -1
    expect(faces.lookOf(9, false)).toBeNull()
    expect(faces.lookOf(9, true)).not.toBeNull()
    hue = 5
    expect(faces.lookOf(9, false)).toEqual({ ...facesOf(peoples).lookOf(9, false), hue: 5 } as FaceLook)
    expect(faces.lookOf(peoples.origins.length, false)).toBeNull()
  })

  test('two living peoples of one charge never share a coat, and their pictures are plainly unlike', () => {
    for (const [save, peoples] of Object.entries(SAVES)) {
      const faces = facesOf(peoples)
      const byCharge = new Map<string, FaceLook[]>()
      for (const civ of peoples.living) {
        const l = faces.lookOf(civ, false) as FaceLook
        byCharge.set(l.charge, [...(byCharge.get(l.charge) ?? []), l])
      }
      for (const [charge, group] of byCharge) {
        const coats = group.map((l) => {
          const kit = new FaceKit(new Rng(1), l, 0)
          return JSON.stringify(kit.coat(charge as keyof typeof COATS))
        })
        expect(`${save} ${charge} ${new Set(coats).size}`).toBe(`${save} ${charge} ${group.length}`)
        const plain = group.map((l) => draw({ ...l, civ: 7, home: 'land', brokeAway: false, stage: STAGE.starfaring, hue: 2 }))
        plain.forEach((a, i) => plain.slice(0, i).forEach((b) => expect(apart(a, b)).toBeGreaterThan(PIXELS * 0.1)))
      }
    }
  })

  test('every charge has five coats or more, and no coat and shape come back together before all were used', () => {
    for (const charge of EVERY_CHARGE) {
      const coats = COATS[charge]
      expect(coats.length).toBeGreaterThanOrEqual(5)
      expect(new Set(coats).size).toBe(coats.length)
      for (const shapes of [2, 3]) {
        const pairs = Array.from({ length: coats.length * shapes }, (_, turn) => {
          const kit = new FaceKit(new Rng(1), look({ charge, turn }), 0)
          return `${kit.coat(charge)} ${kit.shape(charge, shapes)}`
        })
        expect(new Set(pairs).size).toBe(pairs.length)
      }
    }
  })

  test('the shield and the face say the same in every state', () => {
    const info = (over: object) => ({ id: 0, parent: -1, homeSys: 40, slot: 1, stage: STAGE.starfaring, flags: 0, ...over })
    const civs = new Map([[0, info({})], [1, info({ parent: 0 })], [2, info({ stage: STAGE.settled })]])
    const epitaphs = new Map([[3, { parent: -1, homeSys: 40, slot: 1, ice: false, stars: true }], [4, { parent: 0, homeSys: 40, slot: -1, ice: false, stars: false }]])
    const book = { civs, epitaphs } as unknown as ConstructorParameters<typeof CivShields>[0]['book'] & CivFacesDeps['book']
    const shields = new CivShields({ seed: 3, book, hues: { hueOf: (civ) => civ, patternOf: () => 0 }, nodOf: (civ) => (civ === 2 ? 'worm' : null) })
    const faces = new CivFaces({ seed: 3, book, shields })
    for (let civ = 0; civ < 5; civ++) {
      const gone = civ > 2
      const shield = shields.lookOf(civ, gone)
      const face = faces.lookOf(civ, gone) as FaceLook
      expect([face.charge, face.home, face.brokeAway, face.gone, face.stage === STAGE.starfaring]).toEqual([shield.charge, shield.home, shield.brokeAway, gone, shield.stars])
      expect(face.hue).toBe(gone ? -1 : civ)
    }
  })
})

describe('drawing', () => {
  test('every charge and every special people draws, in palette inks, and no two alike', () => {
    const seen = new Map<string, string>()
    for (const charge of DRAWN) {
      const picture = draw(look({ charge }))
      expect(picture.length).toBe(PIXELS)
      expect(picture.every((ink) => ink < PALETTE_ABGR.length)).toBe(true)
      expect(apart(picture, viewOf(look({ charge })))).toBeGreaterThan(PIXELS * 0.2)
      const key = picture.join()
      expect(`${charge} like ${seen.get(key) ?? 'none'}`).toBe(`${charge} like none`)
      seen.set(key, charge)
    }
  })

  test('the body stays the same through every stage, hue and end; only clothes and view change', () => {
    for (const charge of DRAWN) {
      const bodies = new Set([...STAGES.map((stage) => bodyOf(look({ charge, stage }))), bodyOf(look({ charge, hue: 6 })), bodyOf(look({ charge, hue: -1, gone: true }))])
      expect(`${charge} ${bodies.size}`).toBe(`${charge} 1`)
    }
    const pictures = STAGES.map((stage) => draw(look({ stage })).join())
    expect(new Set(pictures).size).toBe(STAGES.length)
  })

  test('each frame of a living face is another picture, and a breakaway shows it', () => {
    for (const charge of ['rabbit', 'octopus', 'cube'] as const) {
      expect(new Set(FACE_FRAMES.map((frame) => draw(look({ charge }), frame).join())).size).toBe(FACE_FRAMES.length)
    }
    expect(draw(look({ brokeAway: true })).join()).not.toBe(draw(look()).join())
  })

  test('a gone people is drawn in greys of the palette alone', () => {
    const allowed = new Set<number>([...GONE_GREYS, 0])
    for (const charge of ['flower', 'fox', 'warrior'] as const) {
      expect([...draw(look({ charge, hue: -1, gone: true }))].filter((ink) => !allowed.has(ink))).toEqual([])
    }
  })
})

describe('the studio', () => {
  test('works for its slice only, a step at least, and draws the resting face first', () => {
    let time = 0
    const studio = new FaceStudio(() => time++)
    let asks = 1
    let drawn = studio.ask(look(), true)
    while (drawn.size === 0 && asks < 500) {
      drawn = studio.ask(look(), true)
      asks++
    }
    expect([...drawn.keys()]).toEqual(['rest'])
    expect(asks).toBeGreaterThan(5)
  })

  test('keeps the last looks only, and draws nothing again that it keeps', () => {
    const studio = new FaceStudio(() => 0)
    const first = studio.ask(look({ civ: 0 }), false).get('rest')
    for (let civ = 1; civ < FACES_KEPT; civ++) {
      studio.ask(look({ civ }), false)
    }
    expect(studio.ask(look({ civ: 0 }), false).get('rest')).toBe(first as Uint8Array)
    for (let civ = 100; civ < 100 + FACES_KEPT; civ++) {
      studio.ask(look({ civ }), false)
    }
    expect(studio.size).toBe(FACES_KEPT)
    expect(studio.ask(look({ civ: 0 }), false).get('rest')).not.toBe(first as Uint8Array)
  })

  test('the frames that move are drawn only for a face that moves', () => {
    const studio = new FaceStudio(() => 0)
    for (let k = 0; k < 6; k++) {
      studio.ask(look(), false)
    }
    expect([...studio.ask(look(), false).keys()]).toEqual(['rest'])
    for (let k = 0; k < 4; k++) {
      studio.ask(look(), true)
    }
    expect([...studio.ask(look(), true).keys()]).toEqual([...FACE_FRAMES])
  })

  test('two looks never share a key', () => {
    const looks = [look(), look({ civ: 8 }), look({ turn: 1 }), look({ hue: 3 }), look({ stage: 0 }), look({ brokeAway: true }), look({ gone: true }), look({ home: 'sea' }), look({ charge: 'fox' }), look({ seed: 4 })]
    expect(new Set(looks.map(faceKey)).size).toBe(looks.length)
  })
})

describe('the portrait on the card', () => {
  const mount = (run: (portrait: CivPortrait, painted: (Uint8Array | null)[]) => void): void =>
    withStubDom(() => {
      const painted: (Uint8Array | null)[] = []
      run(new CivPortrait(new FaceStudio(() => 0), (_, picture) => painted.push(picture)), painted)
    })

  test('touches the canvas only when another picture is due, and only when shown', () => {
    mount((portrait, painted) => {
      expect(painted.length).toBe(0)
      const span = FACE_LOOP.seconds * 1000
      let changes = 0
      let last: FaceFrame | null = null
      for (let ms = 0; ms < span * 2; ms += 16) {
        portrait.show(7, 'The Cakali', look(), ms)
        const frame = frameAt(7, ms)
        if (ms >= span && frame !== last) {
          changes++
        }
        last = ms >= span ? frame : null
        if (ms < span && ms + 16 >= span) {
          painted.length = 0
        }
      }
      expect(painted.length).toBeGreaterThan(8)
      expect(Math.abs(painted.length - changes)).toBeLessThanOrEqual(1)
    })
  })

  test('nothing is painted while facts are missing, and then only the right face', () => {
    mount((portrait, painted) => {
      setMotionSetting('on')
      portrait.show(7, 'The Cakali', null, 0)
      portrait.show(7, 'The Cakali', null, 16)
      expect(painted).toEqual([])
      portrait.show(7, 'The Cakali', look(), 32)
      expect(painted.map((p) => p?.join())).toEqual([draw(look()).join()])
      portrait.show(8, 'The Sypalo', null, 48)
      expect(painted.length).toBe(2)
      expect(painted[1]).toBeNull()
    })
  })

  test('a people whose look changes keeps its picture until the new one is drawn', () => {
    withStubDom(() => {
      let time = 0
      const painted: (Uint8Array | null)[] = []
      const portrait = new CivPortrait(new FaceStudio(() => time++), (_, picture) => painted.push(picture))
      setMotionSetting('on')
      for (let k = 0; k < 200; k++) {
        portrait.show(7, 'The Cakali', look({ stage: k < 100 ? STAGE.settled : STAGE.worldwide }), 0)
      }
      expect(painted.map((p) => p?.join())).toEqual([draw(look({ stage: STAGE.settled })).join(), draw(look({ stage: STAGE.worldwide })).join()])
    })
  })

  test('is still under reduced motion, follows a change of it, and a gone people is always still', () => {
    mount((portrait, painted) => {
      const minute = (l: FaceLook): number => {
        painted.length = 0
        for (let ms = 0; ms < 30000; ms += 50) {
          portrait.show(l.civ, 'The Cakali', l, ms)
        }
        return painted.length
      }
      setMotionSetting('on')
      expect(minute(look())).toBe(1)
      expect(minute(look({ civ: 9, hue: -1, gone: true }))).toBe(1)
      setMotionSetting('off')
      expect(minute(look({ civ: 9, hue: -1, gone: true }))).toBe(0)
      expect(minute(look())).toBeGreaterThan(10)
    })
  })

  test('holds still while the game is paused and carries on from where it stopped', () => {
    mount((portrait, painted) => {
      setMotionSetting('off')
      for (let k = 0; k < 8; k++) {
        portrait.show(7, 'The Cakali', look(), 0)
      }
      let blink = 0
      while (frameAt(7, blink) !== 'blink') {
        blink += 10
      }
      portrait.show(7, 'The Cakali', look(), blink)
      painted.length = 0
      const span = FACE_LOOP.seconds * 1000
      for (let ms = blink; ms < blink + span * 3; ms += 50) {
        portrait.show(7, 'The Cakali', look(), ms, true)
      }
      expect(painted).toEqual([])
      const resumed = blink + span * 3 + 1234
      const seen: string[] = []
      const due: string[] = []
      let last = draw(look(), 'blink').join()
      for (let ms = 0; ms < span; ms += 50) {
        painted.length = 0
        portrait.show(7, 'The Cakali', look(), resumed + ms)
        const picture = draw(look(), frameAt(7, blink + ms)).join()
        seen.push(...painted.map((p) => `${ms} ${p?.join()}`))
        if (picture !== last) {
          due.push(`${ms} ${picture}`)
        }
        last = picture
      }
      expect(due.length).toBeGreaterThan(4)
      expect(seen).toEqual(due)
    })
  })

  test('a card opened on pause builds the resting face and keeps it', () => {
    withStubDom(() => {
      setMotionSetting('off')
      let time = 0
      const painted: (Uint8Array | null)[] = []
      const studio = new FaceStudio(() => time++)
      const portrait = new CivPortrait(studio, (_, picture) => painted.push(picture))
      for (let ms = 0; ms < 30000; ms += 50) {
        portrait.show(7, 'The Cakali', look(), ms, true)
      }
      expect(painted.map((p) => p?.join())).toEqual([draw(look()).join()])
      expect([...studio.ask(look(), false).keys()]).toEqual(['rest'])
      for (let ms = 0; ms < 30000; ms += 50) {
        portrait.show(7, 'The Cakali', look(), ms)
      }
      let blink = 0
      while (frameAt(9, blink) !== 'blink') {
        blink += 10
      }
      for (let ms = 0; ms < 30000; ms += 50) {
        portrait.show(9, 'The Sypalo', look({ civ: 9 }), ms)
      }
      portrait.show(7, 'The Cakali', look(), blink)
      painted.length = 0
      for (let k = 0; k < 20; k++) {
        portrait.show(9, 'The Sypalo', look({ civ: 9 }), blink + k, true)
      }
      expect(painted.map((p) => p?.join())).toEqual([draw(look({ civ: 9 })).join()])
    })
  })

  test('the card shows it with its name for a screen reader, and works without a face', () => {
    withStubDom((ui) => {
      const tips = { owns: () => false } as unknown as TipLayer
      const card = new PeopleCard(ui as unknown as HTMLElement, tips, { frame: () => {}, back: () => {}, more: () => {}, eye: () => {}, close: () => {}, ask: () => {}, turned: () => {} })
      const people: CivTabView = { civ: 4, name: 'The Cakali', hue: '#fff', crest: '', ended: false, ladder: [], holds: [], history: null, meters: [], lines: [], turns: [], relations: [] }
      const key = keyOf('home', { ui: 'play' }, KEY_TEXT.home, () => {})
      const view: PeopleCardView = { people, stars: null, watching: false, mood: 'calm', title: '', why: '', icon: '', keys: [key, key, key], others: [], ask: null, let: null }
      const shown = spyOn(CivPortrait.prototype, 'show')
      card.show(view)
      card.show({ ...view, people: { ...people, paused: true } })
      expect(shown.mock.calls.map((call) => call[4] === true)).toEqual([false, true])
      shown.mockRestore()
      const canvas = (card.root as unknown as StubElement).find((node) => node.className === 'card-civ-face')
      expect(canvas.map((node) => [node.attributes['aria-label'], node.attributes.role])).toEqual([['Portrait of the Cakali', 'img']])
    })
  })
})

describe('the card of a place held by a people', () => {
  const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  Object.assign(row, { 0: 0, 1: -1, 2: 10, 3: 2, 4: -1, 6: STAGE.starfaring, 9: 1, 13: -1 })

  const frameAtSpeed = (speed: number): FrameData =>
    ({
      count: 1,
      id: Int32Array.from([10]),
      sysId: Int32Array.from([10]),
      kind: Uint8Array.from([Kind.Star]),
      sysMask: Uint32Array.from([1]),
      x: Float64Array.from([0]),
      y: Float64Array.from([0]),
      time: 5000,
      epochTime: 4000,
      worldYear: 1e10,
      speed,
      paceScale: 1,
      civRows: Float64Array.from(row),
      civEpitaphs: new Float64Array(0),
      civAsks: new Float64Array(0),
      civLights: lightTable([]),
      civShips: new Float64Array(0),
    }) as unknown as FrameData

  test('has its face as soon as the map hue is given, and says when the game is paused', () => {
    withStubDom((root) => {
      const doc = (globalThis as unknown as { document: { addEventListener?: () => void } }).document
      doc.addEventListener = () => {}
      const g = globalThis as { window?: unknown }
      const held = g.window
      g.window = { addEventListener: () => {} }
      try {
        const running = frameAtSpeed(1)
        const none = (): void => {}
        const page = new CivPage({
          seed: 90210,
          ui: root as unknown as HTMLElement,
          client: { latest: running, command: none },
          storage: { get: () => null, set: none },
          saved: { rows: [], planetSaved: () => false },
          systemOf: () => -1,
          log: { hasPinned: () => false, push: none },
          toasts: { push: none, hint: none },
          galaxies: () => [],
          autopilot: () => false,
          focus: none,
          lifeRung: () => 0,
          covered: () => false,
          pace: { attachPlayer: none, attachHold: none, sync: none, dropAtOnce: none },
        } as unknown as CivPageDeps)
        page.layer.book.read(running)
        const before = page.cardFor(running, 0, null, 1000).view
        expect(before?.civ).toBe(0)
        expect(before?.face).toBeNull()
        page.layer.hues.deal(0, (civ) => page.layer.book.civs.get(civ))
        const after = page.cardFor(running, 0, null, 1000).view
        expect(after?.face?.hue).toBe(page.layer.hues.hueOf(0))
        expect(after?.paused).toBe(false)
        expect(page.cardFor(frameAtSpeed(0), 0, null, 1000).view?.paused).toBe(true)
        expect(page.cardFor(running, 0, null, 1000).view?.paused).toBe(false)
      } finally {
        g.window = held
      }
    })
  })
})
