import { afterAll, describe, expect, test } from 'bun:test'
import { SavedBook } from '../src/app/savedBodies'
import { CloseUp, type FlightLink } from '../src/app/closeUp'
import type { FlightJob } from '../src/app/focus'
import { layoutGalaxyLabels, LABEL_BOX_PX, type LabelView } from '../src/galaxies/labels'
import type { Galaxy } from '../src/galaxies/tracker'
import { Camera } from '../src/render/camera'
import { CloudLayer } from '../src/render/cloudLayer'
import { openingLook } from '../src/render/opening'
import { RemnantBook } from '../src/render/remnantBook'
import type { NeutronFacts } from '../src/render/remnantLook'
import { motionTime } from '../src/render/stars'
import { stepStarTime } from '../src/render/starTime'
import { CloseHints } from '../src/ui/closeHints'
import { Selection } from '../src/ui/selection'
import { observedToasts } from '../src/ui/toastPolicy'

const PULSAR: NeutronFacts = { mass: 4.2, age: 30, progenitor: 30, pulsar: true, beam: 1, periodS: 0.2, sense: 1 }

describe('a pause stops what turns by itself', () => {
  afterAll(() => stepStarTime(undefined, 0))

  test('the motion clock and a neutron star hold while the world stands, and go on from there', () => {
    const book = new RemnantBook()
    let world = 0
    let wall = 0
    const frame = (moves: boolean): [number, number] => {
      wall += 0.05
      world += moves ? 1 : 0
      stepStarTime(world, wall)
      return [motionTime(wall), book.neutron(1, PULSAR, wall, 0).phase]
    }
    stepStarTime(undefined, 0)
    frame(true)
    const [time, phase] = frame(true)
    for (let k = 0; k < 40; k++) {
      const [t, p] = frame(false)
      expect(t).toBeCloseTo(time, 9)
      expect(p).toBeCloseTo(phase, 9)
    }
    const [after, turned] = frame(true)
    expect(after - time).toBeCloseTo(0.05, 9)
    expect(turned).not.toBeCloseTo(phase, 6)
  })
})

describe('framing a body far off the screen', () => {
  const frameFrom = (distance: number): FlightJob[] => {
    const camera = new Camera()
    camera.setView(426, 266)
    camera.zoom = 4000
    const flights: FlightJob[] = []
    const closeUp = new CloseUp({
      seed: 1,
      client: { latest: null },
      camera,
      intake: { drawn: { pick: {}, systemTime: 0 } } as never,
      selection: new Selection(),
      selector: { bodyOfSelection: () => null, chooseSelf: () => {}, lockBody: () => {} } as never,
      lookup: { focusWorld: (_b: unknown, _v: unknown, _t: number, out: { x: number; y: number }) => Object.assign(out, { x: distance, y: 0 }) } as never,
      clouds: () => false,
      flight: { startFlight: (job: FlightJob) => flights.push(job), cancelFlight: () => {}, remember: () => {} } as unknown as FlightLink,
      artW: () => 426,
      artH: () => 266,
      viewMinPx: () => 266,
      centres: () => [],
      blocked: () => {},
      now: () => 0,
    })
    closeUp.targets.maxOf = () => 9000
    closeUp.frameZoomOf = () => 500
    closeUp.frame({ starId: 3, planetIndex: 0, moonIndex: null })
    return flights
  }

  test('it is flown to by the camera flight, which zooms out on the way, and arrives in the close-up', () => {
    expect(frameFrom(50)).toEqual([expect.objectContaining({ arrive: 'close', zoom: 500 })])
  })

  test('a near one still glides straight in', () => {
    expect(frameFrom(0.05)).toEqual([])
  })
})

describe('canvas labels and hints', () => {
  test('a kept galaxy label with no free spot goes under the panel', () => {
    const view: LabelView = { zoom: 1, viewW: 1000, viewH: 800, worldToScreenX: (x) => x + 500, worldToScreenY: (y) => y + 20 }
    const galaxy = { uid: 1, name: 'G', members: new Set<number>(), cx: 0, cy: 0, radius: 10, count: 40, established: true } as unknown as Galaxy
    const panel = { x: 0, y: 0, w: 2000, h: 200 }
    const [label] = layoutGalaxyLabels([galaxy], view, [], undefined, 1, [panel])
    expect(label.y - LABEL_BOX_PX.h / 2).toBeGreaterThanOrEqual(panel.h)
  })

  test('the close-up hint is taken away when the close-up is left', () => {
    let gone = 0
    const hints = new CloseHints({ get: () => null, set: () => {} } as never, () => () => {
      gone += 1
    })
    hints.fire('firstClose')
    hints.leftCloseUp()
    hints.leftCloseUp()
    expect(gone).toBe(1)
  })

  test('the toasts the page shows hints through hand on the way to take one away', () => {
    const taken: string[] = []
    const sink = observedToasts({ push: () => {}, hint: (text) => () => taken.push(text) }, () => {}, () => false)
    const takeAway = sink.hint('Drag')
    expect(taken).toEqual([])
    takeAway?.()
    expect(taken).toEqual(['Drag'])
  })
})

describe('the far flight costs', () => {
  test('a backdrop with the bang glow gone is composed once', () => {
    const clouds = new CloudLayer()
    clouds.ensure(360, 240)
    const draw = (x: number): void => {
      clouds.clear()
      clouds.setBackdrop(openingLook(1000), { x, y: 0 })
      clouds.finish()
    }
    draw(0)
    clouds.backdrop[0] = 7
    draw(50)
    expect(clouds.backdrop[0]).toBe(7)
  })

  test('the adopted names are read once however many records ask', async () => {
    let reads = 0
    const book = new SavedBook(() => {
      reads += 1
      return [7]
    })
    for (let k = 0; k < 100; k++) {
      expect(book.has(7)).toBe(true)
    }
    expect(reads).toBe(1)
    await Promise.resolve()
    book.has(7)
    expect(reads).toBe(2)
  })
})
