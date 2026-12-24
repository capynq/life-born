import { describe, expect, test } from 'bun:test'
import { CloseUp, type FlightLink } from '../src/app/closeUp'
import { Input } from '../src/app/input'
import { Camera } from '../src/render/camera'
import { Z0, type CloseBody } from '../src/render/closeup'
import { attachInput, type InputHandlers } from '../src/ui/input'
import { Selection, lockFollowBody } from '../src/ui/selection'

const STAR = { x: 100, y: 50 }
const PLANET = { x: 100.4, y: 50.1 }
const STAR_ID = 7
const PLANET_BODY: CloseBody = { starId: STAR_ID, planetIndex: 2, moonIndex: null }
const STAR_BODY: CloseBody = { starId: STAR_ID, planetIndex: null, moonIndex: null }

function rig(zoom: number, maxOf = 9000, galaxy: number | null = null) {
  const camera = new Camera()
  camera.setView(426, 266)
  camera.zoom = zoom
  camera.x = STAR.x
  camera.y = STAR.y
  const selection = new Selection()
  let chosen: CloseBody | null = null
  const calls: string[] = []
  const selector = {
    bodyOfSelection: () => chosen,
    selectStar: (id: number) => {
      selection.select(id)
      chosen = { starId: id, planetIndex: null, moonIndex: null }
      calls.push('selectStar')
    },
    applyBody: (b: CloseBody) => {
      selection.select(b.starId)
      chosen = b
      calls.push(`apply:${b.planetIndex}`)
    },
    setFollowing: () => {
      if (!selection.following) {
        selection.toggleFollow(chosen !== null)
      } else {
        selection.setFollowBody(chosen !== null)
      }
    },
    stopFollowing: () => selection.stopFollowing(),
    chooseSelf: () => {
      chosen = STAR_BODY
    },
    dropSelf: () => {},
    lockBody: () => lockFollowBody(selection),
    unlockBody: () => selection.setFollowBody(false),
    planet: null,
    self: false,
    selectPlanet: () => {},
    snapshot: () => ({ star: selection.id, planet: null, following: selection.following, galaxy }),
    clear: () => {
      selection.clear()
      chosen = null
      calls.push('clear')
    },
  }
  const lookup = {
    focusWorld: (b: CloseBody, _view: unknown, _t: number, out: { x: number; y: number }) => {
      const at = b.planetIndex === null ? STAR : PLANET
      out.x = at.x
      out.y = at.y
      return true
    },
    systemAround: () => ({ planets: [], belts: [] }),
    systemIdOfBody: () => STAR_ID,
  }
  const flight: FlightLink = {
    startFlight: () => calls.push('startFlight'),
    cancelFlight: () => {},
    flyToSelection: () => calls.push('fly'),
    dive: () => {},
    backOut: () => calls.push('backOut'),
    remember: () => {},
    busy: () => false,
    keepZoomPoint: () => {},
  }
  const closeUp = new CloseUp({
    seed: 1,
    client: { latest: null },
    camera,
    intake: { drawn: { pick: { id: [STAR_ID], x: [STAR.x], y: [STAR.y], count: 1 }, systemTime: 0 } } as never,
    selection,
    selector: selector as never,
    lookup: lookup as never,
    clouds: () => false,
    flight,
    artW: () => 426,
    artH: () => 266,
    viewMinPx: () => 266,
    centres: () => [],
    blocked: () => calls.push('blocked'),
    now: () => 0,
  })
  closeUp.targets.maxOf = () => maxOf
  closeUp.targets.frameOf = () => maxOf / 2
  return { closeUp, camera, selection, selector, calls, chosen: () => chosen }
}

describe('a click selects the body and brings it to the centre', () => {
  test('a planet is selected and followed, and the zoom stays', () => {
    const r = rig(Z0 * 0.9)
    r.closeUp.pick(PLANET_BODY)
    expect(r.chosen()).toEqual(PLANET_BODY)
    expect(r.selection.following).toBe(true)
    expect(r.selection.followsBody).toBe(true)
    expect(r.camera.zoom).toBeCloseTo(Z0 * 0.9, 9)
    expect(r.closeUp.glide.active).toBe(false)
  })

  test('a star on the map is selected as a star', () => {
    const r = rig(10)
    r.closeUp.pick(STAR_BODY)
    expect(r.calls).toContain('selectStar')
    expect(r.selection.following).toBe(true)
  })

  test('a body the view is already past is framed, not left too big to see', () => {
    const r = rig(Z0 * 40, Z0 * 4)
    r.closeUp.pick(PLANET_BODY)
    expect(r.closeUp.glide.active).toBe(true)
  })

  test('the wheel after a click zooms the picked body wherever the pointer is', () => {
    const r = rig(Z0 * 0.9)
    r.closeUp.pick(PLANET_BODY)
    r.camera.x = PLANET.x
    r.camera.y = PLANET.y
    const x = r.camera.worldToScreenX(PLANET.x)
    const y = r.camera.worldToScreenY(PLANET.y)
    r.closeUp.zoomBy(5, 5, 1.5, STAR_BODY)
    expect(r.chosen()).toEqual(PLANET_BODY)
    expect(r.camera.worldToScreenX(PLANET.x)).toBeCloseTo(x, 6)
    expect(r.camera.worldToScreenY(PLANET.y)).toBeCloseTo(y, 6)
  })
})

describe('the wheel never changes a selection', () => {
  test('a notch past the stop over a body leaves a selected galaxy selected', () => {
    const r = rig(Z0, 9000, 3)
    r.closeUp.zoomBy(30, 30, 1.25, PLANET_BODY)
    r.closeUp.zoomBy(30, 30, 1.25, STAR_BODY)
    expect(r.chosen()).toBeNull()
    expect(r.selection.id).toBeNull()
    expect(r.calls.filter((c) => c !== 'blocked')).toEqual([])
  })

  test('with nothing selected the same notch takes the body under the pointer', () => {
    const r = rig(Z0)
    r.closeUp.zoomBy(30, 30, 1.25, PLANET_BODY)
    expect(r.chosen()).toEqual(PLANET_BODY)
  })
})

describe('a double click is one click and one dive', () => {
  test('the second tap does not click again', () => {
    const listeners = new Map<string, (event: unknown) => void>()
    const canvas = {
      addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
      removeEventListener: () => {},
      setPointerCapture: () => {},
      hasPointerCapture: () => false,
      releasePointerCapture: () => {},
    }
    const seen: string[] = []
    const handlers: InputHandlers = { onPan: () => {}, onZoom: () => {}, onClick: () => seen.push('click'), onDoubleClick: () => seen.push('double'), onHover: () => {}, onHoverEnd: () => {}, onKey: () => {} }
    const holder = globalThis as unknown as { window?: unknown }
    const previous = holder.window
    holder.window = { addEventListener: () => {}, removeEventListener: () => {} }
    try {
      attachInput(canvas as never, handlers)
      for (const timeStamp of [1000, 1100]) {
        const event = { clientX: 30, clientY: 30, pointerId: 1, pointerType: 'mouse', buttons: 1, timeStamp }
        listeners.get('pointerdown')?.({ ...event, type: 'pointerdown' })
        listeners.get('pointerup')?.({ ...event, type: 'pointerup' })
      }
    } finally {
      holder.window = previous
    }
    expect(seen).toEqual(['click', 'double'])
  })
})

/* The page's pointer handling over the rig, with nothing drawn under the pointer. */
function emptyClicks(r: ReturnType<typeof rig>): { click: () => void; twice: () => void } {
  const listeners = new Map<string, (event: unknown) => void>()
  const canvas = {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    removeEventListener: () => {},
    setPointerCapture: () => {},
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
  }
  let at = 0
  const tap = (): void => {
    at += 100
    const event = { clientX: 30, clientY: 30, pointerId: 1, pointerType: 'mouse', buttons: 1, timeStamp: at }
    listeners.get('pointerdown')?.({ ...event, type: 'pointerdown' })
    listeners.get('pointerup')?.({ ...event, type: 'pointerup' })
  }
  const holder = globalThis as unknown as { window?: unknown }
  const previous = holder.window
  holder.window = { addEventListener: () => {}, removeEventListener: () => {} }
  try {
    new Input({
      canvas: canvas as never,
      camera: r.camera,
      client: { latest: { epoch: 'cosmos' } as never },
      intake: { drawn: { pick: {} } as never },
      cam: { job: null } as never,
      closeUp: r.closeUp,
      selector: r.selector as never,
      markers: { pickDrawn: () => null },
      borders: { galaxyAt: () => null },
      opening: { singularityDistance: () => Number.POSITIVE_INFINITY, stage: { worldPaused: false } },
      bangFx: { press: () => true, called: true },
      onboarding: { notify: () => {} },
      help: { isOpen: false },
      actions: {} as never,
      now: () => at,
    })
  } finally {
    holder.window = previous
  }
  return {
    click: () => {
      at += 1000
      tap()
    },
    twice: () => {
      at += 1000
      tap()
      tap()
    },
  }
}

describe('empty space lets go', () => {
  test.each([
    ['map', 10],
    ['system', Z0 * 0.9],
  ])('a click on empty space at %s zoom deselects and leaves the camera', (_name, zoom) => {
    const r = rig(zoom)
    r.closeUp.pick(PLANET_BODY)
    const pose = r.camera.pose()
    emptyClicks(r).click()
    expect(r.chosen()).toBeNull()
    expect(r.selection.id).toBeNull()
    expect(r.selection.following).toBe(false)
    expect(r.camera.pose()).toEqual(pose)
  })

  test('a click on empty space in a close-up does nothing', () => {
    const r = rig(Z0 * 4)
    r.closeUp.pick(PLANET_BODY)
    expect(r.closeUp.closeShown()).toBe(true)
    const pose = r.camera.pose()
    emptyClicks(r).click()
    expect(r.chosen()).toEqual(PLANET_BODY)
    expect(r.selection.following).toBe(true)
    expect(r.camera.pose()).toEqual(pose)
    expect(r.calls).not.toContain('clear')
  })

  test('a double click on empty space deselects and steps out once', () => {
    const r = rig(Z0 * 0.9)
    r.closeUp.pick(PLANET_BODY)
    emptyClicks(r).twice()
    expect(r.selection.id).toBeNull()
    expect(r.selection.following).toBe(false)
    expect(r.calls.filter((c) => c === 'clear')).toHaveLength(1)
    expect(r.calls.filter((c) => c === 'backOut')).toHaveLength(1)
  })

  test('inside a city a click does nothing and a double click steps out of it', () => {
    for (const [inside, expected] of [[true, ['out']], [false, []]] as const) {
      const r = rig(Z0 * 4)
      const steps: string[] = []
      const closeUp = { city: { active: inside, click: () => true }, closeShown: () => true, backOutStep: () => steps.push('out'), diveIn: () => steps.push('dive'), traveling: false }
      emptyClicks({ ...r, closeUp: closeUp as never }).twice()
      expect(steps).toEqual([...expected])
      expect(r.calls).not.toContain('clear')
    }
  })

  test('a double click on empty space in a close-up leaves it for the system, the body still held', () => {
    const r = rig(Z0 * 4)
    r.closeUp.pick(PLANET_BODY)
    emptyClicks(r).twice()
    expect(r.chosen()).toEqual(PLANET_BODY)
    expect(r.selection.following).toBe(true)
    expect(r.closeUp.glide.active).toBe(true)
    expect(r.calls).not.toContain('backOut')
  })
})
