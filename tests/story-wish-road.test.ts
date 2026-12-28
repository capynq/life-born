import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { placesOf } from '../src/story/grow/places'
import { hangNow, rimAt } from '../src/story/glint/onWorld'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { canLand, groundWorldOf, isClouded } from '../src/story/land/ground/groundWorld'
import { cellOn, MAP, placeOf } from '../src/story/land/spot'
import { PARTS } from '../src/story/flight/ship.constants'
import type { World } from '../src/story/system/storySystem'
import { tellOf } from '../src/story/scan/space/tells'
import { GROUND_CUE } from '../src/story/hints/hints.constants'
import type { Aims } from '../src/story/wish/aims'
import { isFound, type Aim } from '../src/story/wish/where/goal'
import { answerGround, openPage, StillWorker, storyAt, wakeStory } from './helpers/storyPage'
import { firstStar, openAge600 } from './helpers/storyStar'

let page: ReturnType<typeof openPage>
beforeEach(() => void (page = openPage()))
afterEach(() => page.leave())

const { frame } = openAge600()
const SEEDS = [7, 1001, 2, 42, 365] as const
type Want = 'iron' | 'water'

/* At the first star of a universe, every globe made. */
function arrived(seed: number) {
  const s = wakeStory(frame, seed, storyAt(firstStar(frame, seed)))
  s.step(5)
  const { stay } = s.journey
  if (stay === null) {
    throw new Error('she did not come to her star')
  }
  const { landings, scene, finds } = stay
  const { system } = scene.flight
  const gen = Reflect.get(s.globes, 'gen') as number
  for (const { id, prep } of rigPrepsOf(system)) {
    const firm = canLand(prep) && !isClouded(prep)
    StillWorker.of('globe.worker').answer({ gen, picture: { id, r: 3, size: 2, made: true, turn: 0, buffer: new ArrayBuffer(16), places: firm ? placesOf(groundWorldOf(prep, 0), prep) : [], beds: [] } })
  }
  const aims = Reflect.get(Reflect.get(landings, 'told') as object, 'aims') as Aims
  return { ...s, landings, land: landings.land, scene, finds, system, aims, firm: system.worlds.filter((w) => canLand(rigPrepsOf(system)[w.id].prep)) }
}
type Star = ReturnType<typeof arrived>

const wishing = (s: Star): string | null => (Reflect.get(s.aims, 'wish') as { id: string | null }).id
const liesOn = (s: Star): { cell: unknown; here: boolean } => Reflect.get(s.aims, 'lies') as { cell: unknown; here: boolean }
/* Water is in his sight; or iron is, or he is led to some that lies further off. */
const seen = (s: Star, want: Want): boolean => (want === 'iron' ? liesOn(s).cell !== s.land.ship : (Reflect.get(s.aims, 'ground') as { shore: unknown }).shore !== null)

function keep({ needs }: Star, want: Want, flies: boolean): void {
  needs.fuel = 1
  needs.air = want === 'water' ? 0.2 : 1
  for (const k of PARTS) {
    needs.parts[k] = want === 'water' ? 1 : flies ? 0.8 : 0.5
  }
}

/* Down where the ring is, or on the middle of the world. */
function comesDown(s: Star, w: World, aim: Aim | null, bare = false): void {
  const { ship } = s.scene.flight
  Object.assign(ship, { x: w.x + w.r, y: w.y, vx: w.vx, vy: w.vy })
  ship.feel(s.system)
  s.step(0.1)
  const at = aim !== null && isFound(aim) ? placeOf(hangNow({ flight: s.scene.flight, globes: s.globes, since: 0 }, w), aim.cell) : null
  s.lore.did('land')
  s.landings.begin(w, at?.front === true ? at.x : 0, at?.front === true ? at.y : 0)
  answerGround()
  s.step(8)
  expect(s.land.phase).toBe('foot')
  if (bare) {
    const { things } = s.land.works.bench.yard
    things.splice(0, Infinity, ...things.filter((k) => k.kind !== 'iron'))
  }
  s.step(4)
}

function goesUp(s: Star): void {
  s.lore.did('rise')
  s.land.ports.done({ u: 0, v: 0 })
  s.step(3)
}

/* He goes where the wish leads him, from a ground that has nothing of it, until it is there: how often he rose. `poor`: the iron of the next one is gone too. */
function follows(s: Star, want: Want, flies: boolean, poor = false): { rises: number; been: string[] } {
  const been: string[] = []
  for (let rises = 0; rises < 5; rises++) {
    if (rises > 0) {
      const { beacon } = s.scene
      const aim = beacon?.aim ?? null
      const w = beacon?.world ?? null
      if (w === null) {
        return { rises: -1, been }
      }
      const spot = `${w.id}/${aim !== null && isFound(aim) ? aim.cell : ''}`
      expect(been).not.toContain(spot)
      been.push(spot)
      comesDown(s, w, aim, poor && rises === 1)
    }
    keep(s, want, flies)
    s.step(1)
    if (rises > 0 && seen(s, want)) {
      return { rises, been }
    }
    goesUp(s)
  }
  return { rises: 9, been }
}

describe('a wish that this ground can not grant', () => {
  test.each(SEEDS)('leads to iron after two rises at the most, and she is whole: universe %d', (seed) => {
    const s = arrived(seed)
    keep(s, 'iron', false)
    comesDown(s, s.firm[0], null, true)
    const { rises } = follows(s, 'iron', false)
    expect(rises).toBeGreaterThan(0)
    expect(rises).toBeLessThan(3)
    expect(wishing(s)).toBe('mend')
    for (const k of PARTS) {
      s.needs.parts[k] = 1
    }
    s.step(3)
    expect(wishing(s)).not.toBe('mend')
  })
  test.each(SEEDS)('leads on from a second one that is as poor: universe %d', (seed) => {
    const s = arrived(seed)
    keep(s, 'iron', false)
    comesDown(s, s.firm[0], null, true)
    expect(follows(s, 'iron', false, true).rises).toBe(2)
  })
  test.each(SEEDS)('leads to water after two rises at the most: universe %d', (seed) => {
    const s = arrived(seed)
    keep(s, 'water', true)
    const dry = s.firm.find((w) => s.globes.placesOn(w.id).every((k) => k.kind !== 'water')) ?? s.firm[0]
    comesDown(s, dry, null)
    const wet = s.firm.some((w) => s.globes.placesOn(w.id).some((k) => k.kind === 'water'))
    const { rises } = follows(s, 'water', true)
    if (wet) {
      expect([1, 2]).toContain(rises)
    }
    expect(wishing(s)).toBe('air')
    s.needs.air = 1
    s.step(3)
    expect(wishing(s)).not.toBe('air')
  })
})

describe('what he goes for', () => {
  test('is had elsewhere once the ground had none in sight for a while, and he remembers it until some is seen', () => {
    const s = arrived(7)
    keep(s, 'iron', false)
    comesDown(s, s.firm[0], null, true)
    const { slot } = s.system.facts.planets[s.firm[0].planet]
    const bare = (): unknown => s.finds.trodden.on(slot, s.firm[0].moon)[0].bare
    expect([bare(), s.aims.serves('rise'), s.aims.serves('visit')]).toEqual([['iron'], true, false])
    const { ship, afoot: { pilot }, works: { bench: { yard } } } = s.land
    yard.things.push({ kind: 'iron', col: Math.round((pilot.col + ship.col) / 2), row: Math.round((pilot.row + ship.row) / 2), id: 77, shape: 0, air: null })
    s.step(1)
    expect([bare(), s.aims.serves('rise')]).toEqual([undefined, false])
  })
})

/* A world her light has told of, with one place of what he needs on it, `u` and `v` of its disc, or as far round its back. */
function ringedPlace(seed: number, u: number, v: number, back = false) {
  const s = arrived(seed)
  const { flight } = s.scene
  const ports = { flight, globes: s.globes, since: 0 }
  const preps = rigPrepsOf(s.system)
  const w = s.firm.find((k) => tellOf(k, preps[k.id].prep).use === 'hull')
  if (w === undefined) {
    throw new Error('no iron here')
  }
  const hang = hangNow(ports, w)
  const front = cellOn(hang, u, v)
  const cell = back ? Array.from({ length: MAP.cols * MAP.rows }, (_, k) => k).find((k) => { const p = placeOf(hang, k); return !p.front && Math.hypot(p.x - u, p.y - v) < 0.1 }) ?? -1 : front
  const gen = Reflect.get(s.globes, 'gen') as number
  StillWorker.of('globe.worker').answer({ gen, picture: { id: w.id, r: 3, size: 2, made: true, turn: 0, buffer: new ArrayBuffer(16), places: [{ kind: 'iron', cell }], beds: [] } })
  s.finds.scan(s.system.facts.planets[w.planet].slot, w.moon)
  s.lore.did('land')
  s.lore.did('rise')
  keep(s, 'iron', false)
  const beside = (turn: number): void => {
    Object.assign(flight.ship, { x: w.x + Math.cos(turn) * w.r * 0.9, y: w.y + Math.sin(turn) * w.r * 0.9, vx: w.vx, vy: w.vy })
    flight.ship.feel(s.system)
    s.step(0.1)
  }
  const presses = (): void => {
    ;(Reflect.get(s.input, 'fresh') as Set<string>).add('KeyE')
    s.step(0.05)
  }
  beside(0)
  s.step(3)
  const touch = Reflect.get(s.landings, 'touch') as { ringed: { u: number; v: number; led?: true } | null }
  return { ...s, w, cell, ports, beside, presses, touch }
}

const SIDES = Array.from({ length: 8 }, (_, k) => (k / 8) * Math.PI * 2)

describe('the ring of the landing', () => {
  test('stands on the place he goes for from every side of the world, and E brings him down there', () => {
    const s = ringedPlace(7, 0.35, -0.3)
    for (const side of SIDES) {
      s.beside(side)
      const { aim } = s.scene.beacon ?? {}
      expect(aim != null && isFound(aim) ? [aim.world.id, aim.cell] : null).toEqual([s.w.id, s.cell])
      const { x, y } = placeOf(hangNow(s.ports, s.w), s.cell)
      expect(s.touch.ringed).toMatchObject({ led: true })
      expect(Math.hypot((s.touch.ringed?.u ?? 9) - x, (s.touch.ringed?.v ?? 9) - y)).toBeLessThan(0.02)
      s.presses()
      expect(s.land.fall?.place).toBe(s.cell)
      goesUp(s)
      keep(s, 'iron', false)
    }
  }, 60000)
  test('is right under her while the place is on the far side, and the one in space shows at the rim which way round', () => {
    const s = ringedPlace(7, 0.35, -0.3, true)
    for (const side of SIDES) {
      s.beside(side)
      const { ship } = s.scene.flight
      expect(s.touch.ringed?.led).toBeUndefined()
      expect(Math.hypot((s.touch.ringed?.u ?? 9) - (ship.x - s.w.x) / s.w.r, (s.touch.ringed?.v ?? 9) - (ship.y - s.w.y) / s.w.r)).toBeLessThan(0.2)
    }
    const rim = rimAt({ ...s.ports, finds: s.finds } as never, s.w, s.cell)
    const { lens } = s.scene.flight
    expect(rim).not.toBeNull()
    expect(Math.hypot((rim?.x ?? 0) - lens.wx(s.w), (rim?.y ?? 0) - lens.wy(s.w))).toBeCloseTo(lens.wr(s.w), 3)
    expect((rim?.x ?? 0) - lens.wx(s.w)).toBeGreaterThan(0)
    s.presses()
    expect(s.land.fall?.place).toBeUndefined()
  }, 60000)
})

describe('where he is led', () => {
  test('is no place by a pole, which never turns to where she could come down on it', () => {
    const s = ringedPlace(7, 0.35, -0.3)
    const hang = hangNow(s.ports, s.w)
    const turns = Array.from({ length: 200 }, (_, k) => ({ ...hang, spin: (k / 200) * Math.PI * 2 }))
    const reached = (cell: number): boolean => turns.some((k) => { const p = placeOf(k, cell); return p.front && Math.hypot(p.x, p.y) < 0.93 })
    const rows = Array.from({ length: MAP.rows }, (_, k) => k * MAP.cols + 5)
    const [far] = rows.filter((k) => !reached(k))
    expect([far === undefined, reached(s.cell)]).toEqual([false, true])
    const gen = Reflect.get(s.globes, 'gen') as number
    const shows = (cells: number[]): void => StillWorker.of('globe.worker').answer({ gen, picture: { id: s.w.id, r: 3, size: 2, made: true, turn: 0, buffer: new ArrayBuffer(16), places: cells.map((cell) => ({ kind: 'iron', cell })), beds: [] } })
    const led = (): Aim | null => {
      s.beside(0)
      s.step(3)
      return s.scene.beacon?.aim ?? null
    }
    shows([far])
    expect(led()).toBe(s.w)
    shows([far, s.cell])
    expect(led()).toMatchObject({ world: s.w, cell: s.cell })
  }, 60000)
  test('rings no place on a world he never looked at', () => {
    for (const seed of SEEDS) {
      const s = arrived(seed)
      s.lore.did('land')
      s.lore.did('rise')
      keep(s, 'iron', false)
      s.step(3)
      const aim = s.scene.beacon?.aim ?? null
      expect(wishing(s)).toBe('mend')
      expect(aim !== null && isFound(aim)).toBe(false)
      expect(aim).not.toBeNull()
    }
  }, 60000)
  test('is water elsewhere on a blue world once he has stood on them all and none had water there', () => {
    const s = arrived(7)
    s.lore.did('land')
    s.lore.did('rise')
    for (const w of s.firm) {
      s.finds.trodden.marks({ sysId: 0, slot: s.system.facts.planets[w.planet].slot, moon: w.moon, spot: 1 }, 'water', true)
    }
    keep(s, 'water', true)
    s.needs.air = 0
    s.step(3)
    expect([wishing(s), s.scene.beacon?.aim]).toMatchObject(['air', { world: { cls: 'temperate' } }])
  })
  test('is to the iron of this ground however far while she can not fly on', () => {
    const s = arrived(7)
    keep(s, 'iron', false)
    comesDown(s, s.firm[0], null, true)
    const { ship, afoot: { pilot }, works: { bench: { yard } } } = s.land
    const far = { kind: 'iron' as const, col: Math.round(ship.col + GROUND_CUE.reach * 1.2), row: Math.round(pilot.row), id: 78, shape: 0, air: null }
    yard.things.push(far)
    s.step(1)
    expect(liesOn(s)).toEqual({ cell: far, here: true })
    keep(s, 'iron', true)
    s.step(1)
    expect(liesOn(s).cell).not.toBe(far)
  })
})
