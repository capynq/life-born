import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { MapScene } from '../src/story/map/mapScene'
import type { Light } from '../src/story/map/stars/reach'
import type { Told } from '../src/story/map/told/told'
import { Known } from '../src/story/map/known'
import { otherAt } from '../src/story/map/stars/pointed'
import { asked } from '../src/story/map/told/asked'
import { REACH } from '../src/story/map/map.constants'
import { Needs } from '../src/story/flight/needs'
import { ORIGIN } from '../src/story/dash/brokenPane.constants'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

function mapped(foot = false): { r: Rig; map: MapScene; told: Told } {
  const r = storyRig()
  expect((r.journey as unknown as { resume(story: object, lastsS: number): boolean }).resume(keptAt(r), 0)).toBe(true)
  expect(r.until(() => r.journey.stay !== null && r.loop.now === r.journey.stay.landings)).toBe(true)
  if (foot) {
    Object.defineProperty(r.journey.stay?.landings, 'down', { get: () => true })
  }
  r.press('KeyM')
  expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
  const map = r.loop.now as MapScene
  return { r, map, told: (map as unknown as { told: Told }).told }
}

function click(r: Rig, at: { x: number; y: number }): void {
  Object.assign(r.input, { mx: at.x, my: at.y, seen: true, clicked: true })
  r.tick()
}

const home = (map: MapScene): Light => (map as unknown as { home: Light }).home
/* On the picture, away from its edge and from every other star. */
const alone = (map: MapScene, of: (light: Light) => boolean): Light => {
  const all = [home(map), ...map.lights]
  const found = map.lights.find((k) => {
    const { x, y } = map.at(k)
    return of(k) && x > 40 && x < 640 && y > 80 && y < 420 && all.every((o) => o === k || Math.hypot(map.at(o).x - x, map.at(o).y - y) > 14)
  })
  expect(found).toBeDefined()
  return found as Light
}

describe('a click on the map', () => {
  test('on her own star, and on one too far, says so in a word; it goes again', () => {
    const { r, map, told } = mapped()
    click(r, map.at(home(map)))
    expect(told.now?.word).toBe('home')
    const far = alone(map, (k) => !k.open && k.units > REACH.units && k.kind === Kind.Star)
    click(r, map.at(far))
    expect(told.now).toMatchObject({ word: 'too far', star: true })
  }, 60_000)
  test('is answered on foot too', () => {
    const { r, map, told } = mapped(true)
    click(r, map.at(alone(map, () => true)))
    expect(['ship first', 'too far']).toContain(told.now?.word as string)
    click(r, map.at(home(map)))
    expect(told.now?.word).toBe('home')
  }, 60_000)
})

/* What is said of a star so far off that was clicked, with her own at the left of it. */
const saidOf = (light: Partial<Light>, on: { foot?: boolean; jumps?: boolean } = {}): string | undefined => {
  const all = [{ du: 0, dv: 0, units: 0, open: false, kind: Kind.Star }, { du: 100, dv: 0, open: false, kind: Kind.Star, ...light }] as Light[]
  const at = (k: Light): { x: number; y: number } => ({ x: 100 + k.du, y: 100 })
  const map = { open: true, w: 720, h: 450, foot: false, jumps: true, needs: new Needs(), at, ...on }
  return asked(map, { mx: 200, my: 100, seen: true, click: () => true }, all, { signAt: () => null, over: () => false } as never)[1]?.word
}

describe('her own star', () => {
  const lights = [{ du: 0, dv: 0, open: false }, { du: 10, dv: 0, open: true }] as Light[]
  const onto = { x: (k: Light) => k.du, y: () => 0 }
  test('is none to leap to, though an open one stands close by', () => {
    expect(otherAt(lights, onto, 0, 0)).toBeNull()
    expect(otherAt(lights, onto, 9, 0)).toBe(lights[1])
  })
  test('its word leaves the signs over it free', () => {
    const known = new Known({} as never, {} as never)
    ;(known as unknown as { laid: object[] }).laid = [{ what: 'water', x: 100, y: 80 }]
    expect(known.over({ x: 104, y: 100 })).toBe(true)
    expect(known.over({ x: 104, y: 70 })).toBe(false)
    expect(known.over({ x: 300, y: 100 })).toBe(false)
  })
})

describe('a star she cannot go to', () => {
  test('is too far only when it is; near, it has no worlds, or waits for him to be aboard; what she lacks for the leap needs no word', () => {
    expect(saidOf({ units: REACH.units + 1 })).toBe('too far')
    expect(saidOf({ units: REACH.units })).toBe('no worlds')
    expect(saidOf({ units: 10 }, { foot: true })).toBe('ship first')
    expect(saidOf({ units: 10 }, { jumps: false })).toBe('')
  })
})

describe('pointed at', () => {
  test('a whole window says nothing', () => {
    const { r, map, told } = mapped()
    map.needs.parts.window = 1
    Object.assign(r.input, { mx: 720 * ORIGIN.x, my: 450 * ORIGIN.y, seen: true })
    r.tick()
    expect(told.now).toBeNull()
  }, 60_000)
  test('a sign says what it is, and so does the broken glass, but not on foot', () => {
    const { r, map, told } = mapped()
    const { laid } = (map as unknown as { known: { laid: { what: string; x: number; y: number }[] } }).known
    laid.push({ what: 'water', x: 300, y: 200 })
    ;(map as unknown as { known: { signAt: (x: number, y: number) => unknown } }).known.signAt = (x) => (x === 300 ? laid.at(-1) : null)
    Object.assign(r.input, { mx: 300, my: 200, seen: true })
    r.tick()
    expect(told.now).toMatchObject({ word: 'water', star: false })
    map.needs.parts.window = 0.3
    Object.assign(r.input, { mx: 720 * ORIGIN.x, my: 450 * ORIGIN.y })
    r.tick()
    expect(told.now?.word).toBe('window')
  }, 60_000)
  test('a key tapped on a star that is held to leap shows the hold', () => {
    const { r, map } = mapped()
    const { x, y } = map.at(alone(map, (k) => k.open))
    Object.assign(r.input, { mx: x, my: y, seen: true })
    r.tick()
    expect(map.holds('Space')?.act).toBe('leap')
    expect(map.holds('KeyW')).toBeNull()
    expect(map.holds('KeyE')).toBeNull()
  }, 60_000)
})
