import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { RockScene } from '../src/story/belt/rock/rockScene'
import { groundOf } from '../src/story/belt/rock/ground'
import { Finds, noFinds } from '../src/story/hands/finds'
import { wreckWorldOf } from '../src/story/play/wreckWorld'
import { Scout } from '../src/story/scan/space/scout'
import { Flight } from '../src/story/flight/flight'
import { Input } from '../src/story/flight/input'
import { Needs } from '../src/story/flight/needs'
import { newStation } from '../src/story/station/kept'
import { KINDS, LINE } from '../src/story/station/line/line.constants'
import type { Piece } from '../src/story/station/line/scrap'
import { hung } from './helpers/beltRig'
import { leads } from './helpers/pointRig'
import { onFoot } from './helpers/stationRig'
import { standInPage } from './helpers/storyRig'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

let leavePage = (): void => undefined
beforeAll(() => { leavePage = standInPage() })
afterAll(() => leavePage())

const F = 'KeyF'
const SLOW = 100_000
const WORN = { gear: { wears: (piece: string) => piece === 'line', wear: () => true } }
const crateAt = (x: number, y: number): Piece => ({ is: 'crate', ...KINDS.crate, x, y, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, home: { x, y }, broken: false, open: 0, owed: 0 })

describe('the line at a station', () => {
  /* He stands on the roof; the crates hang over it, each at so much from his middle. */
  const under = (...crates: [number, number][]) => {
    const r = onFoot(newStation(0), true, WORN)
    r.go(1)
    const { scene } = r
    const { walker, line } = scene
    const { x, y } = walker.middle
    const all = crates.map(([dx, dy]) => crateAt(x + dx, y + dy))
    line.scrap.all.splice(0, Infinity, ...all)
    const input = (scene as unknown as { ports: { input: object } }).ports.input
    const on = (at: { x: number; y: number }, lead = true): void => {
      const p = scene.onPicture(at.x, at.y)
      Object.assign(input, { mx: p.x, my: p.y, seen: true, leads: lead })
    }
    const ringed = (): number => {
      line.aim.look(0, 0)
      const { now } = line.aim
      return now?.is === 'scrap' ? all.indexOf(now.piece) : -1
    }
    return { ...r, line, walker, all, on, ringed }
  }

  test('takes the farther crate, the one behind him, and with the mouse still what lies the way he looks', () => {
    const r = under([60, -50], [120, -100], [-90, -70])
    r.walker.left = false
    expect(r.ringed()).toBe(0)
    r.on(r.all[1])
    expect(r.ringed()).toBe(1)
    r.on(r.all[2])
    expect(r.ringed()).toBe(2)
    r.go(0.4, [F])
    expect(r.line.held?.prey).toBe(r.all[2])
    expect(r.walker.left).toBe(true)
    const again = under([60, -50], [120, -100], [-90, -70])
    again.walker.left = false
    again.on(again.all[2], false)
    expect(again.ringed()).toBe(0)
  })

  test('keeps a crate that floats by, and goes on to it while he walks the other way', () => {
    const r = under([-90, -80], [70, -60])
    const [gone] = r.all
    const from = r.walker.body.x
    r.go(0.5, ['KeyD'], () => {
      gone.x += 0.1
      gone.y -= 0.05
      r.on(gone)
      return false
    })
    expect(r.walker.body.x).toBeGreaterThan(from + 5)
    expect(r.walker.left).toBe(false)
    const { now } = r.line.aim
    expect(now?.is === 'scrap' && now.piece === gone).toBe(true)
    expect(Math.abs((now?.x ?? 0) - gone.x)).toBeLessThan(1)
  })

  test('with nothing by the pointer nothing is ringed, and the hook goes that way and comes back empty', () => {
    const r = under([-90, -80])
    const { x, y } = r.walker.middle
    const open = { x: x + 90, y: y - 90 }
    r.on(open)
    expect([r.ringed(), r.line.aim.now, r.line.aim.beyond]).toEqual([-1, null, false])
    let near = Infinity
    r.go(0.6, [F], () => {
      near = Math.min(near, Math.hypot(r.line.shot.tip.x - open.x, r.line.shot.tip.y - open.y))
      return false
    })
    expect(near).toBeLessThan(6)
    expect(r.line.held).toBeNull()
  })

  test('tells of a crate that hangs too far off, and does not take the near one for it', () => {
    const r = under([60, -50], [140, -(LINE.reach + 20)])
    r.on(r.all[1])
    expect([r.ringed(), r.line.aim.beyond]).toEqual([-1, true])
    r.on(r.all[0])
    expect([r.ringed(), r.line.aim.beyond]).toEqual([0, false])
  })
})

describe('the torch on a belt rock', () => {
  test('is put to the lump the pointer is on, though another is nearer; with the mouse still to the nearest', () => {
    const lit = (lead: boolean): [number, number] => {
      const { r, belt } = hung(true)
      r.press('KeyE')
      r.tick()
      const rock = belt.rock as RockScene
      const { lodes } = rock.rock
      const pairs = lodes.flatMap((a, n) => lodes.map((b, m) => ({ n, m, off: a === b || a.buried || b.buried ? Infinity : Math.abs(a.x - b.x) })))
      const { n, m } = pairs.reduce((a, b) => (b.off < a.off ? b : a))
      const [near, far] = [lodes[n], lodes[m]]
      /* Two that one stands between. */
      const at = near.x + Math.sign(far.x - near.x) * 6
      rock.walker.put(at, Math.floor(groundOf(rock.rock.line).roofAt(at)))
      Object.assign(far, { x: at + Math.sign(far.x - near.x) * 14, y: near.y })
      Object.assign(r.input, { mx: rock.at.x + far.x, my: rock.at.y + far.y, seen: true, leads: lead })
      r.keys.add(F)
      r.press(F)
      r.tick()
      const on = rock.working.on?.at.col ?? NaN
      return [Math.abs(on - near.x), Math.abs(on - far.x)]
    }
    expect(lit(true)[1]).toBe(0)
    expect(lit(false)[0]).toBe(0)
  }, SLOW)
})

describe('the scanner in her nose', () => {
  test('looks at what the pointer is on with Q, behind her, and ahead of her when the mouse lies still', () => {
    const { frame, seed } = openAge600()
    const found = firstStar(frame, seed)
    const flight = new Flight(flownSystem(found), new Needs())
    const finds = new Finds(noFinds(wreckWorldOf(flight.system, found.cradle)))
    flight.berth(flight.system.worlds[1], 720, 450)
    const input = new Input(new EventTarget() as never as HTMLElement, () => 1)
    const scout = new Scout(flight, input, finds)
    const { lens, ship } = flight
    const way = (): number => {
      for (let k = 0; k < 120; k++) {
        Reflect.get(input, 'keys').add('KeyQ')
        scout.step(1 / 60, true, 450)
      }
      return (Reflect.get(scout.ray, 'look') as { dir: number }).dir
    }
    Object.assign(input, { mx: lens.px - Math.cos(ship.heading) * 90, my: lens.py - Math.sin(ship.heading) * 90 })
    leads(input)
    expect(Math.cos(way() - ship.heading)).toBeLessThan(-0.95)
    leads(input, false)
    expect(Math.cos(way() - ship.heading)).toBeGreaterThan(0.95)
  })
})
