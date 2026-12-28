import { Screen } from '../../src/story/base/screen'
import type { Input } from '../../src/story/flight/input'
import { newStation, type StationKept } from '../../src/story/station/kept'
import type { StationPorts } from '../../src/story/station/scene/ports'
import { StationScene } from '../../src/story/station/stationScene'
import { huskPlan } from '../../src/story/station/husk/husk'
import { PLANS } from '../../src/story/station/plans/plans'
import { WATCH } from '../../src/story/station/plans/watch'
import { Sheets } from '../../src/story/station/view/sheets'
import { Solid } from '../../src/story/station/walk/solid'

/* The hull of the dark post, for asking what is hard of it. */
export const POST = Solid.of(WATCH)
export const { dock: DOCK } = WATCH

/* The stars about it: three, one of them with a people. */
const AROUND = [{ x: 0, y: 0.3 }, { x: 0.5, y: -0.4 }, { x: -1, y: 0 }].map((at, k) => ({ ...at, ink: [200, 210, 255] as const, lived: k === 1 }))

export interface OnFoot {
  scene: StationScene
  kept: StationKept
  given: string[]
  did: string[]
  home(): number
  /* For so many seconds with these keys down; `each` is asked after every frame, and true ends it. */
  go(seconds: number, keys?: readonly string[], each?: () => boolean): void
  /* The left button goes down on a place of the station, and up again there. */
  click(x: number, y: number): void
  /* He is taken hold of, drawn by so much, and let go. */
  pull(dx: number, dy: number): void
  /* The left button goes down and is led from place to place, each asked for anew every frame, until `till`. */
  lead(at: () => { x: number; y: number }, seconds: number, till: () => boolean): void
  /* With "Mouse control" off: the pointer goes to a place of the station, and the left button down or up. */
  hand(x: number, y: number, down?: boolean): void
  paint(): Screen
}

/* A pilot on a dark station, with hands of the test's own and no page. */
export function onFoot(kept = newStation(0), calm = false, more: Partial<StationPorts> = {}): OnFoot {
  const keys = new Set<string>()
  const fresh = new Set<string>()
  const input = {
    mx: 0, my: 0, seen: false, byMouse: false, held: false, clicked: false, mouse: true, leads: false, grips: false, gripped: false, lost: false, shows: 1,
    down: (a: string, b = a) => (keys.has(a) || keys.has(b) ? 1 : 0), took: (code: string) => fresh.delete(code),
    click() { const was = this.clicked; this.clicked = false; return was },
    grip() { const was = this.gripped; this.gripped = false; return was },
    forget() { fresh.clear(); this.clicked = this.gripped = false },
  }
  const given: string[] = []
  const did: string[] = []
  let homes = 0
  const scene = new StationScene({
    input: input as unknown as Input, calm, kept, sheets: new Sheets(kept.kind === 'husk' ? huskPlan(kept.seed ?? 0) : PLANS[kept.kind === 'yard' ? 'watch' : kept.kind]), far: null, yard: null, view: null, sky: () => undefined, world: () => null, ship: () => undefined,
    around: () => AROUND, gives: (load) => void given.push(load), did: (act) => void did.push(act), done: () => { homes++ }, ...more,
  })
  const screen = new Screen()
  screen.size(720, 450, false)
  scene.fit(screen)
  /* The picture has closed in before he can step out. */
  scene.eyes.zoom.home(false)
  for (let k = 0; k < 600; k++) {
    scene.eyes.zoom.step(1 / 120)
  }
  scene.begin()
  const point = (x: number, y: number): void => {
    const at = scene.onPicture(x, y)
    Object.assign(input, { mx: at.x, my: at.y, seen: true })
  }
  const rig: OnFoot = {
    scene, kept, given, did, home: () => homes,
    go(seconds, down = [], each) {
      down.filter((k) => !keys.has(k)).forEach((k) => fresh.add(k))
      keys.clear()
      down.forEach((k) => keys.add(k))
      for (let k = 0; k < seconds * 120; k++) {
        scene.step(1 / 120)
        /* As the page does: what nothing took in its step is gone. */
        fresh.clear()
        input.gripped = false
        if (each?.() === true) {
          return
        }
      }
    },
    click(x, y) {
      point(x, y)
      Object.assign(input, { held: true, clicked: true })
      rig.go(0.05)
      input.held = false
    },
    pull(dx, dy) {
      const { x, y } = scene.walker.middle
      point(x, y)
      Object.assign(input, { held: true, clicked: true })
      rig.go(0.05)
      point(x + dx, y + dy)
      rig.go(0.3)
      input.held = false
      rig.go(0.02)
    },
    lead(at, seconds, till) {
      const first = at()
      point(first.x, first.y)
      Object.assign(input, { held: true, clicked: true })
      for (let k = 0; k < seconds * 60 && !till(); k++) {
        const { x, y } = at()
        point(x, y)
        rig.go(1 / 60)
      }
      input.held = false
      rig.go(0.05)
    },
    hand(x, y, down) {
      point(x, y)
      const presses = down === true && !input.grips
      Object.assign(input, { mouse: false, leads: true, grips: down ?? input.grips, gripped: input.gripped || presses, lost: presses ? false : input.lost })
    },
    paint: () => {
      scene.paint(screen, 0)
      return screen
    },
  }
  return rig
}
