import { Screen } from '../../src/story/base/screen'
import type { Input } from '../../src/story/flight/input'
import { newStation, type StationKept } from '../../src/story/station/kept'
import { StationScene } from '../../src/story/station/stationScene'
import { Sheets } from '../../src/story/station/view/sheets'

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
  paint(): Screen
}

/* A pilot on a dark station, with hands of the test's own and no page. */
export function onFoot(kept = newStation(0), calm = false): OnFoot {
  const keys = new Set<string>()
  const fresh = new Set<string>()
  const input = {
    mx: 0, my: 0, seen: false, byMouse: false, held: false, clicked: false,
    down: (a: string, b = a) => (keys.has(a) || keys.has(b) ? 1 : 0), took: (code: string) => fresh.delete(code),
    click() { const was = this.clicked; this.clicked = false; return was },
    forget() { fresh.clear(); this.clicked = false },
  }
  const given: string[] = []
  const did: string[] = []
  let homes = 0
  const scene = new StationScene({
    input: input as unknown as Input, calm, kept, sheets: new Sheets(), sky: () => undefined, world: () => null, ship: () => undefined,
    gives: (load) => void given.push(load), did: (act) => void did.push(act), done: () => { homes++ },
  })
  const screen = new Screen()
  screen.size(720, 450, false)
  scene.fit(screen)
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
    paint: () => {
      scene.paint(screen, 0)
      return screen
    },
  }
  return rig
}
