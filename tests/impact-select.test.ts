import { describe, expect, test } from 'bun:test'
import { sameBody, bodyKey } from '../src/app/focus'
import { SelectionControl, type SelectionControlDeps } from '../src/app/selectionControl'
import { WorldLookup } from '../src/app/worldLookup'
import { Camera } from '../src/render/camera'
import { pickTarget, type PickView } from '../src/render/pick'
import { planetAnchorInto } from '../src/render/planets'
import type { ImpactDrawSet, ImpactItem } from '../src/render/impactTypes'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'
import { Selection } from '../src/ui/selection'
import { ImpactWiring } from '../src/app/impactWiring'
import type { TickContext } from '../src/app/tickContext'
import { SpeedControl } from '../src/ui/speed'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { IMPACT_COL, IMPACT_COLUMNS, IMPACT_ROW_CAP } from '../src/worker/impactTables'
import type { FrameData } from '../src/worker/protocol'

const SEED = 1
const HOST = 12
const TIME = 3
const KEY = 99

function systemId(): number {
  for (let id = 1; id < 10000; id++) {
    if (systemOfStar(SEED, id).planets.length > 0) {
      return id
    }
  }
  throw new Error('no system')
}

const id = systemId()
const spec = systemOfStar(SEED, id)
const planet = spec.planets[0]

function control(): { selector: SelectionControl; selection: Selection } {
  const selection = new Selection()
  const deps = {
    model: selection,
    galaxyWatch: { drop() {}, select() {}, setFollowing() {}, sel: null },
    milestones: { markDone() {} },
    lookup: { systemAround: () => spec },
    names: { endingOf: () => undefined },
    client: { latest: null },
    now: () => 0,
  } as unknown as SelectionControlDeps
  return { selector: new SelectionControl(deps), selection }
}

function item(dx: number, dy: number, landed = false): ImpactItem {
  return { key: KEY, slot: planet.index, tier: 3, dx, dy, landed } as ImpactItem
}

function view(): PickView {
  return { count: 1, id: [id], kind: [Kind.Star], x: [0], y: [0], radius: [1], flags: [0] }
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(400, 300)
  camera.x = 0
  camera.y = 0
  camera.zoom = zoom
  return camera
}

const set = (...items: ImpactItem[]): ImpactDrawSet => ({ hostId: id, items })

describe('a comet is a selectable body (LB-129 P2)', () => {
  test('selecting one keeps its target slot as the planet and names the comet in the body', () => {
    const { selector } = control()
    selector.selectComet(HOST, planet.index, KEY)
    expect(selector.planet?.comet).toBe(KEY)
    const body = selector.bodyOfSelection()
    expect(body).toEqual({ starId: HOST, planetIndex: planet.index, moonIndex: null, comet: KEY })
    expect(sameBody(body!, { starId: HOST, planetIndex: planet.index, moonIndex: null })).toBe(false)
    expect(bodyKey(body!)).not.toBe(bodyKey({ starId: HOST, planetIndex: planet.index, moonIndex: null }))
  })

  test('when the row lands the planet is selected in its place and the follow of the body is kept', () => {
    const { selector, selection } = control()
    selector.selectComet(HOST, planet.index, KEY)
    selector.setFollowing(true)
    expect(selection.followsBody).toBe(true)
    selector.endComet()
    expect(selector.planet?.comet).toBeUndefined()
    expect(selector.planet?.index).toBe(planet.index)
    expect(selector.bodyOfSelection()).toEqual({ starId: HOST, planetIndex: planet.index, moonIndex: null })
    expect(selection.following).toBe(true)
    expect(selection.followsBody).toBe(true)
  })

  test('applyBody of a comet body selects the comet, not the planet', () => {
    const { selector } = control()
    selector.applyBody({ starId: HOST, planetIndex: planet.index, moonIndex: null, comet: KEY })
    expect(selector.planet?.comet).toBe(KEY)
  })

  test('the camera follows the comet head: focusWorld reads its drawn offset, and none once it is gone', () => {
    const lookup = new WorldLookup({ seed: SEED, client: { latest: null }, naming: { hostSpecOf: () => spec }, names: {}, galaxies: {}, rogueCauses: {} } as never)
    Object.assign(lookup, { slotOfStar: () => ({ state: 'present', planet }), systemAround: () => spec })
    lookup.comets = (key) => (key === KEY ? item(0.4, -0.2) : undefined)
    const out = { x: 0, y: 0 }
    const positions = { id: [HOST], count: 1, x: [10], y: [20] }
    expect(lookup.focusWorld({ starId: HOST, planetIndex: planet.index, moonIndex: null, comet: KEY }, positions, 0, out)).toBe(true)
    expect(out).toEqual({ x: 10.4, y: 19.8 })
    expect(lookup.focusWorld({ starId: HOST, planetIndex: planet.index, moonIndex: null, comet: KEY + 1 }, positions, 0, out)).toBe(false)
  })
})

describe('picking a comet head', () => {
  const camera = cameraAt(80)
  const starX = camera.worldToScreenX(0)
  const starY = camera.worldToScreenY(0)

  test('a click on the head picks the comet with its row key and target slot', () => {
    const head = item(0.9, 0.7)
    const hit = pickTarget(view(), camera, starX + head.dx * 80, starY + head.dy * 80, TIME, SEED, 0, false, set(head))
    expect(hit).toMatchObject({ kind: 'comet', key: KEY, planetIndex: planet.index, starId: id })
  })

  test('no comet is picked where the pointer is not on a head, and landed ones are not picked', () => {
    const head = item(0.9, 0.7)
    expect(pickTarget(view(), camera, starX + head.dx * 80 + 40, starY + head.dy * 80 + 40, TIME, SEED, 0, false, set(head))?.kind).not.toBe('comet')
    const landed = item(0.9, 0.7, true)
    expect(pickTarget(view(), camera, starX + landed.dx * 80, starY + landed.dy * 80, TIME, SEED, 0, false, set(landed))?.kind).not.toBe('comet')
  })

  test('a planet under the pointer is preferred when the head is over it too: the planet is the steadier target', () => {
    const anchor = { x: 0, y: 0 }
    planetAnchorInto(anchor, starX, starY, 80, planet, TIME)
    const head = item((anchor.x - starX) / 80, (anchor.y - starY) / 80)
    const hit = pickTarget(view(), camera, anchor.x, anchor.y, TIME, SEED, 0, false, set(head))
    expect(hit?.kind).toBe('planet')
  })

  test('without a watched set nothing changes', () => {
    expect(pickTarget(view(), camera, starX + 70, starY + 56, TIME, SEED, 0, false, null)?.kind).not.toBe('comet')
  })
})

describe('the selection falls back to the planet when the row lands', () => {
  const HIT_STEP = 500
  const HIT_EPOCH = 321.5
  const HIT_YEAR = Math.floor(HIT_EPOCH * YEARS_PER_GAME_SECOND)

  function frame(opts: { steps: number; rows: boolean; stamp: number }): FrameData {
    const rows = new Float64Array(IMPACT_ROW_CAP * IMPACT_COLUMNS)
    rows[IMPACT_COL.key] = KEY
    rows[IMPACT_COL.slot] = planet.index
    rows[IMPACT_COL.tier] = 3
    rows[IMPACT_COL.hitStep] = HIT_STEP
    rows[IMPACT_COL.hitYear] = HIT_YEAR
    rows[IMPACT_COL.hitEpoch] = HIT_EPOCH
    rows[IMPACT_COL.approach] = 0.6
    rows[IMPACT_COL.sizeKm] = 400
    return { steps: opts.steps, paceScale: 1, worldYear: 0, speed: 1, count: 1, id: Uint32Array.of(HOST), kind: Uint8Array.of(Kind.Star), sysId: Int32Array.of(-1), mass: Float32Array.of(12), impactHost: HOST, impactStamp: opts.stamp, impactCount: opts.rows ? 1 : 0, impactRows: rows, impactHold: -1 } as unknown as FrameData
  }

  test('a comet that lands is the planet again in the same step, and a live one stays selected', () => {
    let ended = 0
    const selected = { index: planet.index, name: planet.name, moon: null, comet: KEY as number | undefined }
    const lookup = { systemAround: () => spec, comets: () => undefined, landed: () => undefined } as unknown as ConstructorParameters<typeof ImpactWiring>[0]['lookup']
    const wiring = new ImpactWiring({
      client: { watchImpacts: () => {}, onFrame: null },
      lookup,
      selector: {
        snapshot: () => ({ star: HOST, planet: planet.name, following: true, galaxy: null }),
        get planet() {
          return selected
        },
        starIndex: () => 0,
        endComet: () => {
          ended++
          selected.comet = undefined
        },
      },
      speed: new SpeedControl(1),
      pace: { sync() {} },
      watching: () => false,
      busy: () => false,
    })
    const tick = { systemTime: HIT_EPOCH - 4 / YEARS_PER_GAME_SECOND, systemAlpha: 1, at: 0 } as TickContext
    const falling = frame({ steps: 10, rows: true, stamp: 1 })
    wiring.look.store.take(falling)
    wiring.step(tick, falling)
    expect(wiring.look.liveItem(KEY)).toBeDefined()
    expect(ended).toBe(0)
    const landed = frame({ steps: HIT_STEP, rows: false, stamp: 2 })
    wiring.look.store.take(landed)
    wiring.step({ ...tick, systemTime: HIT_EPOCH, at: 10 } as TickContext, landed)
    expect(wiring.look.liveItem(KEY)).toBeUndefined()
    expect(wiring.look.landedOf(planet.index)).toBeDefined()
    expect(ended).toBe(1)
    expect(selected.comet).toBeUndefined()
  })
})
