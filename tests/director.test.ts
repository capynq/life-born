import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { HOLD_MS, IDLE_MS, IdleTour, NOTABLE_WINDOW_S, RECENT_LIMIT, STAR_AFTERMATH_MS, STAR_HOLD_MS, STARS_EVERY, TOUR_MIN_STARS, WORLDS_EVERY, TOUR_SMALL_STARS, tourCaption, type IdleTourDeps, type TourStar, type TourTarget, type TourTick } from '../src/app/idleTour'
import { directorOf, DEFAULT_SETTINGS, parseSettings, SETTINGS_KEY, tourWorldsOf, updateSettings } from '../src/ui/settings'
import { directorParam } from '../src/ui/params'
import type { Galaxy } from '../src/galaxies/tracker'
import { morphLabel } from '../src/galaxies/morphology'

type Listener = (event: { type: string }) => void

interface FakeNode {
  className: string
  textContent: string
  hidden: boolean
  dataset: Record<string, string>
  classList: { add(name: string): void; remove(name: string): void }
  append(...nodes: unknown[]): void
}

const savedWindow = (globalThis as { window?: unknown }).window
const savedDocument = (globalThis as { document?: unknown }).document
const listeners = new Map<string, Listener[]>()

beforeAll(() => {
  Object.assign(globalThis, {
    window: {
      addEventListener(type: string, listener: Listener) {
        listeners.set(type, [...(listeners.get(type) ?? []), listener])
      },
    },
    document: {
      createElement(): FakeNode {
        return { className: '', textContent: '', hidden: false, dataset: {}, classList: { add() {}, remove() {} }, append() {} }
      },
    },
  })
})

afterAll(() => {
  Object.assign(globalThis, { window: savedWindow, document: savedDocument })
})

function galaxy(uid: number, count: number, established = true): Galaxy {
  return { uid, name: `G${uid}`, count, stars: count, established, morph: 'ELLIPTICAL', size: 'GIANT' } as unknown as Galaxy
}

function rig(overrides: Partial<IdleTourDeps> = {}) {
  listeners.clear()
  const clock = { t: 0 }
  const classes = new Set<string>()
  const appended: FakeNode[] = []
  const ui = {
    classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
    append: (node: FakeNode) => {
      appended.push(node)
    },
  } as unknown as HTMLElement
  const visits: number[] = []
  const holds: boolean[] = []
  const selected: TourTarget[] = []
  let clearCount = 0
  let cancels = 0
  let lets = 0
  let flying = false
  let world: TourTarget | null = null
  const galaxies = [galaxy(1, 10), galaxy(2, 30), galaxy(3, 20, false)]
  const deps: IdleTourDeps = {
    ui,
    reduced: false,
    param: true,
    setting: true,
    now: () => clock.t,
    galaxies: { list: galaxies },
    galaxyWatch: { notableUids: () => [], youngestUid: () => null, chronicleView: () => undefined },
    holdHint: (on) => {
      holds.push(on)
    },
    worlds: true,
    tourWorld: () => world,
    flyGalaxy: (uid) => {
      visits.push(uid)
      flying = true
    },
    select: (target) => {
      selected.push(target)
    },
    clearSelection: () => {
      clearCount++
    },
    cancelMotion: () => {
      cancels++
      flying = false
    },
    letGo: () => {
      lets++
    },
    flying: () => flying,
    ...overrides,
  }
  const tour = new IdleTour(deps)
  return {
    tour,
    classes,
    visits,
    selected,
    holds,
    galaxies,
    clock,
    clears: () => clearCount,
    cancels: () => cancels,
    lets: () => lets,
    line: () => appended[0],
    setWorld: (target: TourTarget | null) => {
      world = target
    },
    land: () => {
      flying = false
    },
    setFlying: (on: boolean) => {
      flying = on
    },
    input: (type = 'pointermove') => {
      for (const listener of listeners.get(type) ?? []) {
        listener({ type })
      }
    },
  }
}

const tick = (at: number, extra: Partial<TourTick> = {}): TourTick => ({ at, simTime: 0, gate: false, following: false, ...extra })

describe('idle tour timing', () => {
  beforeEach(() => {
    listeners.clear()
  })

  test('nothing happens before 30 s of no input, then the HUD fades and a galaxy is visited', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS - 1))
    expect(r.visits).toEqual([])
    expect(r.classes.has('tour-fade')).toBe(false)
    r.tour.tick(tick(IDLE_MS))
    expect(r.classes.has('tour-fade')).toBe(true)
    expect(r.visits).toEqual([2])
  })

  test('the tour holds for 25 s after arrival, then picks the next target and never repeats the last', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    r.land()
    r.tour.tick(tick(IDLE_MS + 1000))
    expect(r.visits).toEqual([2])
    r.tour.tick(tick(IDLE_MS + 1000 + HOLD_MS - 1))
    expect(r.visits).toEqual([2])
    r.tour.tick(tick(IDLE_MS + 1000 + HOLD_MS))
    expect(r.visits).toEqual([2, 1])
  })

  test('a galaxy that dissolves or merges away during the hold ends the hold and the tour moves on', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    r.land()
    r.tour.tick(tick(IDLE_MS + 1000))
    expect(r.visits).toEqual([2])
    const lets = r.lets()
    r.galaxies.splice(
      r.galaxies.findIndex((g) => g.uid === 2),
      1,
    )
    r.tour.tick(tick(IDLE_MS + 2000))
    expect(r.lets()).toBe(lets + 1)
    expect(r.visits).toEqual([2, 1])
  })

  test('a galaxy that is gone while the tour is still flying to it cancels the flight and moves on', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    expect(r.visits).toEqual([2])
    r.galaxies.splice(
      r.galaxies.findIndex((g) => g.uid === 2),
      1,
    )
    r.tour.tick(tick(IDLE_MS + 500))
    expect(r.cancels()).toBe(1)
    expect(r.visits).toEqual([2, 1])
  })

  test('with nothing left to visit the caption is not left over empty sky', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    r.land()
    r.tour.tick(tick(IDLE_MS + 1000))
    r.galaxies.length = 0
    r.tour.tick(tick(IDLE_MS + 2000))
    expect(r.line()?.textContent).toBe(tourCaption(null))
  })

  test('a key takeover restores the HUD at once, cancels the tour flight and selects nothing', () => {
    const r = rig()
    r.clock.t = IDLE_MS
    r.tour.tick(tick(IDLE_MS))
    expect(r.classes.has('tour-fade')).toBe(true)
    r.input('keydown')
    expect(r.classes.has('tour-fade')).toBe(false)
    expect(r.cancels()).toBe(1)
    expect(r.selected).toEqual([])
    r.tour.tick(tick(IDLE_MS + 10))
    expect(r.visits).toEqual([2])
  })

  test('the tour does not start while there is nothing yet to visit', () => {
    const r = rig()
    r.galaxies.length = 0
    r.tour.tick(tick(IDLE_MS))
    expect(r.classes.has('tour-fade')).toBe(false)
    expect(r.line()?.hidden).toBe(true)
    expect(r.visits).toEqual([])
    r.galaxies.push(galaxy(7, 12, false))
    r.tour.tick(tick(IDLE_MS + 1000))
    expect(r.classes.has('tour-fade')).toBe(false)
    r.galaxies.push(galaxy(8, 12))
    r.tour.tick(tick(IDLE_MS + 2000))
    expect(r.classes.has('tour-fade')).toBe(true)
    expect(r.visits).toEqual([8])
  })

  test('a galaxy with too few living stars to draw anything is never visited', () => {
    const r = rig()
    ;(r.galaxies[1] as unknown as { stars: number }).stars = TOUR_MIN_STARS - 1
    r.tour.tick(tick(IDLE_MS))
    expect(r.visits).toEqual([1])
    const only = rig()
    only.galaxies.length = 0
    only.galaxies.push(galaxy(5, TOUR_MIN_STARS - 1))
    only.tour.tick(tick(IDLE_MS))
    expect(only.visits).toEqual([])
    expect(only.classes.has('tour-fade')).toBe(false)
  })

  test('a landing that is not on the galaxy ends the hold at once and the tour moves on', () => {
    let framed = false
    const r = rig({ framed: () => framed })
    r.tour.tick(tick(IDLE_MS))
    expect(r.visits).toEqual([2])
    r.land()
    r.tour.tick(tick(IDLE_MS + 100))
    expect(r.visits).toEqual([2, 1])
    expect(r.line()?.textContent).toBe(tourCaption(null))
    framed = true
    r.land()
    r.tour.tick(tick(IDLE_MS + 200))
    expect(r.line()?.textContent).toBe('Idle tour · G1 · giant elliptical · move the mouse or press a key')
  })

  test('a gate (paused, a panel, the close-up, the end screen, before the bang) stops the tour and fades nothing', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS, { gate: true }))
    expect(r.classes.has('tour-fade')).toBe(false)
    expect(r.visits).toEqual([])
  })

  test('while following something the user chose, the tour only fades the HUD', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS, { following: true }))
    expect(r.classes.has('tour-fade')).toBe(true)
    expect(r.visits).toEqual([])
  })

  test('reduced motion fades the HUD but never moves the camera', () => {
    const r = rig({ reduced: true })
    r.tour.tick(tick(IDLE_MS + HOLD_MS * 4))
    expect(r.classes.has('tour-fade')).toBe(true)
    expect(r.visits).toEqual([])
  })

  test('the setting or the director=0 param switches it off completely', () => {
    const off = rig({ setting: false })
    off.tour.tick(tick(IDLE_MS * 3))
    expect(off.classes.has('tour-fade')).toBe(false)
    expect(off.visits).toEqual([])
    const param = rig({ param: false })
    param.tour.tick(tick(IDLE_MS * 3))
    expect(param.visits).toEqual([])
  })

  test('a notable recent event wins, then a habitable world, before the biggest galaxy', () => {
    const notable = rig({ galaxyWatch: { notableUids: (sim, window) => (sim >= 0 && window === NOTABLE_WINDOW_S ? [1] : []), youngestUid: () => null, chronicleView: () => undefined } })
    notable.tour.tick(tick(IDLE_MS, { simTime: 100 }))
    expect(notable.visits).toEqual([1])

    const world = rig()
    world.setWorld({ kind: 'world', key: 'w4.0', caption: 'Ator e · cold world, water possible', starId: 4, planetIndex: 0, name: 'Ator e' })
    world.tour.tick(tick(IDLE_MS))
    expect(world.visits).toEqual([])
    expect(world.line()?.textContent).toBe('Idle tour · Ator e · cold world, water possible · move the mouse or press a key')
  })

  test('the recent list is short and bounded', () => {
    expect(RECENT_LIMIT).toBeGreaterThanOrEqual(2)
  })
})

describe('ambient tour: no selection, caption, takeover', () => {
  test('a visit clears any unfollowed selection and never selects the target while touring', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    expect(r.clears()).toBe(1)
    expect(r.selected).toEqual([])
    r.tour.tick(tick(IDLE_MS + 1000))
    expect(r.selected).toEqual([])
  })

  test('the tour line names the galaxy with its type once the flight has landed, and the caption helper matches', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    expect(r.line()?.textContent).toBe(tourCaption(null))
    r.land()
    r.tour.tick(tick(IDLE_MS + 100))
    expect(r.line()?.textContent).toBe('Idle tour · G2 · giant elliptical · move the mouse or press a key')
    expect(tourCaption(null)).toBe('Idle tour · move the mouse or press a key')
    expect(tourCaption('X')).toBe('Idle tour · X · move the mouse or press a key')
  })

  test('a mouse takeover selects the target the player was watching, so its card opens', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    r.input('pointermove')
    expect(r.selected).toEqual([{ kind: 'galaxy', key: 'g2', caption: 'G2 · giant elliptical', uid: 2 }])
    expect(r.classes.has('tour-fade')).toBe(false)
  })

  test('a click takeover also selects, and a second move does not select again', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    r.input('pointerdown')
    r.input('pointermove')
    expect(r.selected.length).toBe(1)
  })

  test('a key takeover after a visit does not select, and nothing is selected after a gate stands the tour down', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    r.input('keydown')
    expect(r.selected).toEqual([])
    const g = rig()
    g.tour.tick(tick(IDLE_MS))
    g.tour.tick(tick(IDLE_MS + 1000, { gate: true }))
    g.input('pointermove')
    expect(g.selected).toEqual([])
  })

  test('a world target is selected as a planet on a mouse takeover', () => {
    const r = rig()
    const target: TourTarget = { kind: 'world', key: 'w4.0', caption: 'Ator e · cold world, water possible', starId: 4, planetIndex: 0, name: 'Ator e' }
    r.setWorld(target)
    r.tour.tick(tick(IDLE_MS))
    r.input('wheel')
    expect(r.selected).toEqual([target])
  })
})

describe('idle tour lets go of the ride', () => {
  test('when the hold ends, on any input, and when the tour stands down', () => {
    const hold = rig()
    hold.tour.tick(tick(IDLE_MS))
    hold.land()
    hold.tour.tick(tick(IDLE_MS + 1))
    expect(hold.lets()).toBe(0)
    hold.tour.tick(tick(IDLE_MS + 1 + HOLD_MS))
    expect(hold.lets()).toBe(1)
    const typed = rig()
    typed.tour.tick(tick(IDLE_MS))
    typed.input('keydown')
    expect(typed.lets()).toBe(1)
    typed.input('keydown')
    expect(typed.lets()).toBe(1)
    const gated = rig()
    gated.tour.tick(tick(IDLE_MS))
    gated.tour.tick(tick(IDLE_MS + 1000, { gate: true }))
    gated.tour.tick(tick(IDLE_MS + 2000, { gate: true }))
    expect(gated.lets()).toBe(1)
  })

  test('worlds are left out unless the tour is built to visit them', () => {
    const off = rig({ worlds: false })
    off.setWorld({ kind: 'world', key: 'w4.0', caption: 'Ator e · cold world, water possible', starId: 4, planetIndex: 0, name: 'Ator e' })
    off.tour.tick(tick(IDLE_MS))
    expect(off.visits).toEqual([2])
  })
})

const WORLD: TourTarget = { kind: 'world', key: 'w4.0', caption: 'Ator e · cold world, water possible', starId: 4, planetIndex: 0, name: 'Ator e' }

describe('idle tour worlds', () => {
  test('a world stop clears the selection first, then flies, and is a stop of its own', () => {
    const order: string[] = []
    const r = rig({
      clearSelection: () => order.push('clear'),
      flyWorld: () => order.push('fly'),
    })
    r.setWorld(WORLD)
    r.tour.tick(tick(IDLE_MS))
    expect(order).toEqual(['clear', 'fly'])
    expect(r.visits).toEqual([])
    expect(r.selected).toEqual([])
  })

  test('the setter turns worlds on and off live, and off lets go of a world stop', () => {
    const r = rig({ worlds: false })
    r.setWorld(WORLD)
    r.tour.setWorlds(true)
    r.tour.tick(tick(IDLE_MS))
    expect(r.visits).toEqual([])
    expect(r.tour.autopilot).toBe(true)
    r.tour.setWorlds(false)
    expect(r.tour.autopilot).toBe(false)
    expect(r.lets()).toBe(1)
  })

  test('after a world, WORLDS_EVERY galaxy stops pass before the next world', () => {
    const log: string[] = []
    const r = rig({
      flyWorld: () => log.push('world'),
      flyGalaxy: () => {
        log.push('galaxy')
      },
    })
    r.setWorld(WORLD)
    let at = IDLE_MS
    r.tour.tick(tick(at))
    for (let stop = 0; stop < WORLDS_EVERY + 1; stop++) {
      r.setFlying(false)
      r.tour.tick(tick(at + 1))
      at += 1 + HOLD_MS * 1.2
      r.setFlying(true)
      r.tour.tick(tick(at))
    }
    expect(log).toEqual(['world', ...Array<string>(WORLDS_EVERY).fill('galaxy'), 'world'])
  })

  test('hasWorld, not tourWorld, answers whether there is something to visit', () => {
    let picks = 0
    const r = rig({ galaxies: { list: [] }, hasWorld: () => false, tourWorld: () => (picks++, WORLD) })
    r.tour.tick(tick(IDLE_MS))
    r.tour.tick(tick(IDLE_MS + 1000))
    expect(picks).toBe(0)
    expect(r.tour.autopilot).toBe(false)
  })

  test('a world that is gone ends its stop and the tour moves on', () => {
    let alive = true
    const r = rig({ worldAlive: () => alive })
    r.setWorld(WORLD)
    r.tour.tick(tick(IDLE_MS))
    r.land()
    r.tour.tick(tick(IDLE_MS + 1))
    r.setWorld(null)
    alive = false
    r.tour.tick(tick(IDLE_MS + 2))
    expect(r.visits).toEqual([2])
    expect(r.lets()).toBe(1)
  })
})

describe('idle tour settings and params', () => {
  test('the setting is on by default and stored only when it is off', () => {
    expect(directorOf(parseSettings(null))).toBe(true)
    expect(DEFAULT_SETTINGS).not.toHaveProperty('director')
    const store = new Map<string, string>()
    const kv = { get: (k: string) => store.get(k) ?? null, set: (k: string, v: string) => void store.set(k, v) }
    updateSettings(kv, { director: false })
    expect(JSON.parse(store.get(SETTINGS_KEY) ?? '{}')).toMatchObject({ director: false })
    updateSettings(kv, { director: true })
    expect(JSON.parse(store.get(SETTINGS_KEY) ?? '{}')).not.toHaveProperty('director')
    expect(directorOf(parseSettings(store.get(SETTINGS_KEY) ?? null))).toBe(true)
  })

  test('tour worlds are off by default and stored only when on', () => {
    expect(tourWorldsOf(parseSettings(null))).toBe(false)
    expect(DEFAULT_SETTINGS).not.toHaveProperty('tourWorlds')
    const store = new Map<string, string>()
    const kv = { get: (k: string) => store.get(k) ?? null, set: (k: string, v: string) => void store.set(k, v) }
    updateSettings(kv, { tourWorlds: true })
    expect(JSON.parse(store.get(SETTINGS_KEY) ?? '{}')).toMatchObject({ tourWorlds: true })
    expect(tourWorldsOf(parseSettings(store.get(SETTINGS_KEY) ?? null))).toBe(true)
    updateSettings(kv, { tourWorlds: false })
    expect(JSON.parse(store.get(SETTINGS_KEY) ?? '{}')).not.toHaveProperty('tourWorlds')
    expect(parseSettings('{"uiScale":1,"motion":"auto","clouds":true,"quiet":false,"tourWorlds":"yes"}')).not.toHaveProperty('tourWorlds')
  })

  test('director=0 in the URL turns the tour off, and nothing else does', () => {
    expect(directorParam('')).toBe(true)
    expect(directorParam('?seed=7&resume=0')).toBe(true)
    expect(directorParam('?seed=7&director=0')).toBe(false)
    expect(directorParam('?director=false')).toBe(false)
  })
})

describe('ambient tour: hint hold, caption source and refresh', () => {
  test('the tip bar is held while touring and released on takeover', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    expect(r.holds).toEqual([true])
    r.input('keydown')
    expect(r.holds).toEqual([true, false])
  })

  test('the caption uses the chronicle type, as the card does', () => {
    const r = rig({ galaxyWatch: { notableUids: () => [], youngestUid: () => null, chronicleView: () => ({ type: 'SPIRAL' }) } })
    r.tour.tick(tick(IDLE_MS))
    r.land()
    r.tour.tick(tick(IDLE_MS + 100))
    expect(r.line()?.textContent).toBe(`Idle tour · G2 · ${morphLabel('SPIRAL', 'GIANT').toLowerCase()} · move the mouse or press a key`)
  })

  test('the caption follows the galaxy size as it grows, once a second', () => {
    const r = rig()
    r.tour.tick(tick(IDLE_MS))
    r.land()
    r.tour.tick(tick(IDLE_MS + 100))
    const g2 = r.galaxies.find((g) => g.uid === 2) as unknown as { size: string }
    g2.size = 'STANDARD'
    r.tour.tick(tick(IDLE_MS + 500))
    expect(r.line()?.textContent).toContain('standard')
    r.tour.tick(tick(IDLE_MS + 1000))
    expect(r.line()?.textContent).toBe(`Idle tour · G2 · ${morphLabel('ELLIPTICAL', 'STANDARD').toLowerCase()} · move the mouse or press a key`)
  })
})

describe('tour variety: no lap, bigger galaxies first, dying stars between', () => {
  const STEP = 45000

  function walk(r: ReturnType<typeof rig>, stops: number): void {
    let t = IDLE_MS
    for (let k = 0; k < stops; k++) {
      r.tour.tick(tick(t))
      r.land()
      r.tour.tick(tick(t + 1000))
      t += STEP
    }
  }

  function crowd(r: ReturnType<typeof rig>, counts: number[]): void {
    r.galaxies.length = 0
    counts.forEach((count, k) => r.galaxies.push(galaxy(10 + k, count)))
  }

  test('no galaxy comes back within the last four stops, and the walk uses most of the pool', () => {
    const r = rig()
    crowd(r, [30, 40, 50, 60, 70, 80, 90])
    walk(r, 21)
    for (let k = 0; k < r.visits.length; k++) {
      expect(r.visits.slice(Math.max(0, k - RECENT_LIMIT), k)).not.toContain(r.visits[k])
    }
    expect(new Set(r.visits).size).toBeGreaterThanOrEqual(6)
    expect(r.visits.slice(0, 7)).not.toEqual([...r.visits.slice(7, 14)])
  })

  test('a galaxy with a dozen stars or fewer waits while a bigger one is free', () => {
    const r = rig()
    crowd(r, [TOUR_SMALL_STARS - 2, 40, 50])
    walk(r, 2)
    expect(r.visits).not.toContain(10)
    const only = rig()
    crowd(only, [TOUR_SMALL_STARS - 2])
    walk(only, 1)
    expect(only.visits).toEqual([10])
  })

  test('a galaxy that would be a thin blob waits while a fuller one is free, and goes when none is', () => {
    const thin = new Set([10, 11])
    const r = rig({ thin: (uid) => thin.has(uid) })
    crowd(r, [60, 70, 80])
    walk(r, 1)
    expect(r.visits).toEqual([12])
    const all = rig({ thin: () => true })
    crowd(all, [60, 70])
    walk(all, 1)
    expect(all.visits.length).toBe(1)
  })

  test('with two galaxies the tour still goes back and forth', () => {
    const r = rig()
    crowd(r, [30, 40])
    walk(r, 4)
    expect(r.visits.length).toBe(4)
    for (let k = 1; k < 4; k++) {
      expect(r.visits[k]).not.toBe(r.visits[k - 1])
    }
  })

  test('the hold varies from stop to stop', () => {
    const r = rig()
    crowd(r, [30, 40, 50, 60, 70, 80, 90])
    r.tour.tick(tick(IDLE_MS))
    r.land()
    r.tour.tick(tick(IDLE_MS + 1))
    r.tour.tick(tick(IDLE_MS + 1 + HOLD_MS - 1))
    expect(r.visits.length).toBe(1)
    r.tour.tick(tick(IDLE_MS + 1 + HOLD_MS))
    expect(r.visits.length).toBe(2)
    const second = IDLE_MS + 1 + HOLD_MS
    r.land()
    r.tour.tick(tick(second + 1))
    r.tour.tick(tick(second + 1 + HOLD_MS * 0.5))
    expect(r.visits.length).toBe(2)
    r.tour.tick(tick(second + 1 + HOLD_MS))
    expect(r.visits.length).toBe(3)
  })

  const asked: [number, string][] = []

  function starRig(alive: { on: boolean }, star: { current: TourStar | null }) {
    const flown: number[] = []
    const r = rig({
      tourStar: () => star.current,
      flyStar: (s) => {
        flown.push(s.starId)
        r.setFlying(true)
      },
      starAlive: (id, stop) => {
        asked.push([id, stop])
        return alive.on
      },
    })
    crowd(r, [30, 40, 50, 60, 70, 80, 90])
    return { r, flown, alive }
  }

  const giant: TourStar = { kind: 'giant', starId: 77, uid: 10, caption: 'G10 · a red giant', radius: 4 }

  test('a dying star is visited after a few galaxies, holds for its own time and the same galaxy waits', () => {
    const alive = { on: true }
    const { r, flown } = starRig(alive, { current: giant })
    walk(r, STARS_EVERY)
    expect(flown).toEqual([])
    let t = IDLE_MS + STEP * STARS_EVERY
    r.tour.tick(tick(t))
    expect(flown).toEqual([77])
    r.land()
    r.tour.tick(tick(t + 1000))
    expect(r.line()?.textContent).toBe(tourCaption(giant.caption))
    r.tour.tick(tick(t + 1000 + STAR_HOLD_MS - 1))
    expect(flown.length).toBe(1)
    r.tour.tick(tick(t + 1000 + STAR_HOLD_MS))
    t += 1000 + STAR_HOLD_MS
    expect(r.visits.length).toBe(STARS_EVERY + 1)
    expect(r.visits[STARS_EVERY]).not.toBe(10)
  })

  test('a star that ends during the hold keeps the view for a short aftermath; one gone in flight is dropped; a mouse take-over selects it', () => {
    const alive = { on: true }
    const { r, flown } = starRig(alive, { current: giant })
    walk(r, STARS_EVERY)
    const t = IDLE_MS + STEP * STARS_EVERY
    r.tour.tick(tick(t))
    r.land()
    r.tour.tick(tick(t + 1000))
    alive.on = false
    r.tour.tick(tick(t + 2000))
    expect(r.visits.length).toBe(STARS_EVERY)
    r.tour.tick(tick(t + 2000 + STAR_AFTERMATH_MS - 1))
    expect(r.visits.length).toBe(STARS_EVERY)
    r.tour.tick(tick(t + 2000 + STAR_AFTERMATH_MS))
    expect(r.visits.length).toBe(STARS_EVERY + 1)
    const lost = starRig({ on: true }, { current: giant })
    walk(lost.r, STARS_EVERY)
    lost.r.tour.tick(tick(t))
    expect(lost.flown).toEqual([77])
    lost.alive.on = false
    lost.r.tour.tick(tick(t + 500))
    expect(lost.r.visits.length).toBe(STARS_EVERY + 1)
    alive.on = true
    const again = starRig(alive, { current: giant })
    walk(again.r, STARS_EVERY)
    again.r.tour.tick(tick(t))
    again.r.input('pointermove')
    expect(again.r.selected).toEqual([{ kind: 'star', key: 's77', caption: giant.caption, starId: 77, uid: 10, stop: 'giant' }])
    expect(flown.length).toBe(1)
  })

  test('the stop asks whether the star is still what it was picked as, so a giant that stops being one ends its hold', () => {
    asked.length = 0
    const alive = { on: true }
    const { r } = starRig(alive, { current: giant })
    walk(r, STARS_EVERY)
    const t = IDLE_MS + STEP * STARS_EVERY
    r.tour.tick(tick(t))
    r.land()
    r.tour.tick(tick(t + 1000))
    expect(asked.at(-1)).toEqual([77, 'giant'])
    alive.on = false
    r.tour.tick(tick(t + 2000))
    r.tour.tick(tick(t + 2000 + STAR_AFTERMATH_MS))
    expect(r.visits.length).toBe(STARS_EVERY + 1)
  })

  test('with no dying star on offer every stop is a galaxy', () => {
    const { r, flown } = starRig({ on: true }, { current: null })
    walk(r, 6)
    expect(flown).toEqual([])
    expect(r.visits.length).toBe(6)
  })
})
