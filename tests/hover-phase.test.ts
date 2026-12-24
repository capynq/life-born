import { beforeEach, describe, expect, test } from 'bun:test'
import { BACKDROP_FROM } from '../src/app/citySurface.constants'
import { HoverPhase, type HoverPhaseDeps } from '../src/app/phases/hoverPhase'
import type { TickContext } from '../src/app/tickContext'
import { civWord } from '../src/names/civNames'
import { clearDiscs } from '../src/render/craftDiscs'
import { clearCraftMarks, legMark, tripMark } from '../src/render/craftMarks'
import type { CraftLeg, TripCraft } from '../src/render/trafficTypes'
import { clearWorks } from '../src/render/sceneWorks'
import { COMET_TIP } from '../src/ui/cometText'
import type { FrameData } from '../src/worker/protocol'

/* What wins under the pointer where a launch, a real trip and a comet are drawn close together (LB-143). */

const SEED = 5
const HOME = 70
const FAR = 99
const PROBE = `Probe of ${civWord(SEED, 4)} · to Veru`

let clock = 0
let tripId = 0

/* What the tooltip says at (x, 100). */
function hoverAt(x: number, on: { comet?: boolean; city?: number } = {}): string {
  let said = ''
  const deps = {
    params: { seed: SEED },
    camera: { screenToWorldX: (v: number) => v, screenToWorldY: (v: number) => v, zoom: 1 },
    scene: { borders: { galaxyAt: () => null } },
    tooltip: { show: (text: string) => (said = text), hide: () => (said = '') },
    bangFx: { tooltipQuiet: () => false },
    galaxyLabels: { hoverFromCanvas: () => {} },
    lookup: { hostSpecOf: () => ({ designation: 'Veru', planets: [] }), comets: () => ({ dx: 0, dy: 0 }) },
    markers: { hitAt: () => (on.comet === true ? { kind: 'comet', key: 1, starIndex: 0 } : null) },
    closeUp: { city: on.city === undefined ? null : { active: true, depth: on.city } },
    civPage: { layer: { book: { indexOfSys: new Map([[FAR, 0]]) } } },
    input: { pointer: { x, y: 100 } },
  } as unknown as HoverPhaseDeps
  const c = { at: 0, realTime: (clock += 100), view: { x: [0], y: [0] }, systemTime: 0, overSingularity: false } as unknown as TickContext
  new HoverPhase(deps).hover(c, { id: [FAR] } as unknown as FrameData)
  return said
}

const launchAt = (x: number): void => legMark({ civ: 4, far: FAR, slot: 1, probe: true, inbound: false } as unknown as CraftLeg, HOME, x, 100, 8)
const tripAt = (x: number): void => {
  const trip = { id: ++tripId, civ: 4, kind: 0, fromSlot: 0, fromMoon: -1, toSlot: 1, toSub: -1, depart: 0, arrive: 10, cargo: 0, outcome: 0 } as TripCraft
  Object.assign(tripMark(trip, { sysId: HOME, id: FAR } as never, 5), { x, y: 100, len: 8, hidden: false })
}

beforeEach(() => {
  clearDiscs()
  clearWorks()
  clearCraftMarks()
  hoverAt(-1e4)
})

describe('under the pointer', () => {
  test('the nearer of a launch and a real trip is named', () => {
    launchAt(100)
    tripAt(103)
    expect(hoverAt(100)).toBe(PROBE)
    const trip = hoverAt(103)
    expect(trip).not.toBe(PROBE)
    expect(trip).not.toBe('')
    expect(hoverAt(99)).toBe(PROBE)
  })

  test('a comet is not talked over by a launch', () => {
    launchAt(100)
    expect(hoverAt(100, { comet: true })).toBe(COMET_TIP)
    expect(hoverAt(100)).toBe(PROBE)
  })

  test('what is drawn under a city is named while the globe is still plainly seen, and not once the city covers it', () => {
    launchAt(100)
    tripAt(140)
    const named = (city: number): boolean[] => [100, 140].map((x) => hoverAt(x, { city }) !== '')
    expect(named(BACKDROP_FROM / 2)).toEqual([true, true])
    expect(named(BACKDROP_FROM + 0.05)).toEqual([false, false])
    expect(named(1)).toEqual([false, false])
  })
})
