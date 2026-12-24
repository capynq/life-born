import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { WORLD } from '../src/config'
import { ARRIVING_TICKS } from '../src/app/arrival.constants'
import { CardPhase, type CardPhaseDeps } from '../src/app/phases/cardPhase'
import { CensusPhase, type CensusPhaseDeps } from '../src/app/phases/censusPhase'
import { DrawPhase, type DrawPhaseDeps } from '../src/app/phases/drawPhase'
import { TickContext } from '../src/app/tickContext'
import { ViewRoom } from '../src/app/viewRoom'
import { VIEW_ROOM } from '../src/app/viewRoom.constants'
import type { PageState, SaveRecord } from '../src/save/format'
import { packSave } from '../src/save/packed'
import { SavePersistence } from '../src/save/persist'
import { pixelDataUrl } from '../src/ui/pixelCanvas'
import { SimClient } from '../src/worker/client'
import type { FrameData, ResumeState, ToWorker } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'

/* A loaded universe arrives over three ticks, and nothing of it is lost on the way. */

const FRAME = { count: 0, kind: [], id: [7] } as unknown as FrameData

function census(): CensusPhase {
  return new CensusPhase({ camera: { zoom: 1 }, opening: { bang: { pressed: false } }, input: { pointer: null } } as unknown as CensusPhaseDeps)
}

function arrivingOver(c: TickContext, phase: CensusPhase, ticks: number): number[] {
  return Array.from({ length: ticks }, () => {
    phase.take(c)
    return c.arriving
  })
}

describe('the ticks of an arriving universe', () => {
  test('a loaded universe counts down from the first tick that has a frame', () => {
    const c = new TickContext()
    const phase = census()
    c.epoch = 'cosmos'
    expect(arrivingOver(c, phase, 2)).toEqual([0, 0])
    c.frame = FRAME
    expect(arrivingOver(c, phase, ARRIVING_TICKS + 3)).toEqual([2, 1, 0, 0, 0])
  })

  test('a new universe never arrives', () => {
    const c = new TickContext()
    const phase = census()
    c.frame = FRAME
    c.epoch = 'singularity'
    expect(arrivingOver(c, phase, 2)).toEqual([0, 0])
    c.epoch = 'cosmos'
    expect(arrivingOver(c, phase, 2)).toEqual([0, 0])
  })
})

function labelsAt(arriving: number): number {
  let asked = 0
  const none = (): void => {}
  const phase = new DrawPhase({
    client: { latest: null }, camera: { zoom: 1, viewW: 480, freeH: 270 }, scene: { borders: {}, tags: [], systemVisibility: [] }, toasts: { push: none }, galaxies: { list: [] },
    galaxyWatch: { avoid: () => [], labelList: [], sel: null }, galaxyLabels: { update: none, hovered: null }, systemLabels: { update: none }, toastPolicy: {}, planetToasts: { observe: () => [] }, finder: { refresh: none },
    civPage: { presence: { shareStrip: () => null, labels: () => (asked++, []) } }, closeUp: { city: null },
  } as unknown as DrawPhaseDeps)
  const c = new TickContext()
  c.arriving = arriving
  phase.labels(c)
  return asked
}

const CARD_REACHED = new Error('the card was filled')

function cardRig() {
  const follows: unknown[][] = []
  const marker = { x: 1, y: 2, r: 3 }
  const phase = new CardPhase({
    cam: { followStar: (...args: unknown[]) => follows.push(args) }, selection: { id: 7 }, selector: { sun: null, planet: null }, markers: { bodyMarker: () => marker }, speed: { paused: false }, galaxyWatch: { sel: null },
    card: {
      setEnded: () => {
        throw CARD_REACHED
      },
    },
    fateEnd: { ended: false },
  } as unknown as CardPhaseDeps)
  const c = new TickContext()
  c.index = 0
  return { phase, c, follows, marker }
}

describe('what waits for the later ticks', () => {
  test('the rail, banners and system names are left out of the first tick only', () => {
    expect([labelsAt(ARRIVING_TICKS), labelsAt(ARRIVING_TICKS - 1), labelsAt(0)]).toEqual([0, 1, 1])
  })

  test('the card waits for the last tick, while the selection is marked and followed from the first', () => {
    for (let arriving = ARRIVING_TICKS; arriving > 0; arriving--) {
      const r = cardRig()
      r.c.arriving = arriving
      r.phase.show(r.c, FRAME)
      expect(r.c.selected).toBe(r.marker)
      expect(r.c.labelStarId).toBe(7)
      expect(r.follows).toEqual([[r.c.at, r.c.view, 0, 7, r.c.systemTime]])
    }
    const whole = cardRig()
    expect(() => whole.phase.show(whole.c, FRAME)).toThrow(CARD_REACHED)
  })

  test('the room for the card holds until an arriving universe shows it, however long its ticks are', () => {
    let covered = 0
    const room = new ViewRoom({ camera: { viewH: 600, holdRoom: (now: number) => (covered = now) }, whole: () => false, still: () => true, selected: () => true })
    const slowTick = VIEW_ROOM.expectMs + 100
    room.expect()
    for (let tick = 0; tick <= ARRIVING_TICKS; tick++) {
      room.step(tick * slowTick)
      expect(covered).toBeGreaterThan(0)
    }
    for (let tick = ARRIVING_TICKS + 1; tick <= VIEW_ROOM.expectTicks; tick++) {
      room.step(tick * slowTick)
    }
    expect(covered).toBe(0)
  })
})

function resumeState(): ResumeState {
  const { snapshot, host } = new SimHost({ seed: 1, threads: 0 }).takeSave(0)
  return { snapshot, host }
}

describe('the first autosave of a resumed universe is held by both transports', () => {
  const held = spyOn(SimHost.prototype, 'holdAutosave')
  afterEach(() => {
    held.mockClear()
  })

  test('without a worker', () => {
    SimClient.create(1, { inline: true, resume: resumeState(), autosaveMs: 15_000 }).dispose()
    expect(held).toHaveBeenCalledTimes(1)
    held.mockClear()
    SimClient.create(1, { inline: true, autosaveMs: 15_000 }).dispose()
    expect(held).not.toHaveBeenCalled()
  })

  /* The entry is driven in this thread. Refusing its first frame is what stops its tick loop: it ends on a fault. */
  test('in the worker', async () => {
    const scope = globalThis as unknown as { postMessage?: unknown; onmessage?: ((event: { data: ToWorker }) => void) | null }
    const before = { postMessage: scope.postMessage, onmessage: scope.onmessage }
    let stopped = (): void => {}
    const fault = new Promise<void>((resolve) => {
      stopped = resolve
    })
    scope.postMessage = (message: { type: string }) => {
      if (message.type === 'frame') {
        throw new Error('one frame is enough')
      }
      if (message.type === 'fault') {
        stopped()
      }
    }
    try {
      await import('../src/worker/sim.worker')
      const from = performance.now()
      scope.onmessage!({ data: { type: 'init', seed: 1, world: { scale: WORLD.scale, voidContrast: WORLD.voidContrast }, threads: 0, resume: resumeState(), autosaveMs: 15_000 } })
      expect(held).toHaveBeenCalledTimes(1)
      expect(held.mock.calls[0][0]).toBeGreaterThanOrEqual(from)
      await fault
    } finally {
      scope.postMessage = before.postMessage
      scope.onmessage = before.onmessage
    }
  })
})

const SAVED_VIEW: PageState['view'] = { x: 11, y: 12, zoom: 9000, speed: 1, selectedBody: 7, following: true, planet: { index: 2, moon: null } }
const UNRESTORED_VIEW: PageState['view'] = { x: 11, y: 12, zoom: 25, speed: 1, selectedBody: null, following: false }

async function viewSaved(persist: SavePersistence): Promise<PageState['view'] | undefined> {
  const record = persist.exportNow()
  persist.onSave(packSave({ snapshot: {}, host: {}, steps: 1, time: 1, epochTime: 1 } as never))
  return (await record)?.page.view
}

function resumedPage(live: () => PageState['view']): SavePersistence {
  return new SavePersistence({
    seed: 1,
    options: { scale: 1, voidContrast: 1, spin: null, fate: 'lambda' },
    store: null,
    resumed: { page: { view: SAVED_VIEW, away: {}, lastSeen: {} } } as unknown as SaveRecord,
    readAutosave: () => true,
    writeAutosave: () => {},
    setWorkerAutosave: () => {},
    requestSave: () => {},
    latest: () => FRAME,
    peekFeed: () => [],
    pieces: () => ({ view: live() }) as never,
    isHabitable: () => false,
    yourStars: () => 0,
    galaxyCount: () => 0,
    observeNames: () => {},
    notify: () => {},
    flashSaved: () => {},
  })
}

describe('a save made before the first tick of a resumed universe', () => {
  test('keeps the saved selection and view, and the live pace', async () => {
    const persist = resumedPage(() => ({ ...UNRESTORED_VIEW, speed: 0 }))
    persist.takePendingSelect(null)
    expect(await viewSaved(persist)).toEqual({ ...SAVED_VIEW, speed: 0 })
  })

  test('saves what the page holds once the selection has been taken', async () => {
    const persist = resumedPage(() => UNRESTORED_VIEW)
    expect(persist.takePendingSelect(FRAME)).toEqual({ id: 7, following: true })
    expect(await viewSaved(persist)).toEqual(UNRESTORED_VIEW)
  })
})

/* Reads a colour back as a browser does: an opaque one as #rrggbb, a see-through one as rgba(). */
function browserCanvas() {
  const written: number[][] = []
  const filled: string[] = []
  let style = '#000000'
  const ctx = {
    get fillStyle(): string {
      return style
    },
    set fillStyle(colour: string) {
      const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(colour)
      style = (short === null ? colour : `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`).toLowerCase()
    },
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: ({ data }: { data: Uint8ClampedArray }) => written.push([...data]),
    fillRect: () => filled.push(style),
  }
  return { canvas: { width: 0, height: 0, getContext: () => ctx, toDataURL: () => 'picture' }, written, filled }
}

describe('a small picture', () => {
  test('writes opaque pixels as red, green, blue and fills the see-through ones', () => {
    const g = globalThis as { document?: unknown }
    const before = g.document
    const { canvas, written, filled } = browserCanvas()
    g.document = { createElement: () => canvas }
    try {
      const colours = ['#123456', '#AbC', 'rgba(9, 8, 7, 0.5)', undefined]
      expect(pixelDataUrl(4, 1, (x) => colours[x])).toBe('picture')
      expect(written).toEqual([[0x12, 0x34, 0x56, 255, 0xaa, 0xbb, 0xcc, 255, 0, 0, 0, 0, 0, 0, 0, 0]])
      expect(filled).toEqual(['rgba(9, 8, 7, 0.5)'])
    } finally {
      g.document = before
    }
  })
})
