import { newCell } from '../kit/body'
import { DEPTH, type Draft } from '../kit/draft'
import { barrels } from './rigging'

/* So much room a gun needs on her side, and so far they stand from each other. */
const ROOM = { wide: 46, high: 17, apart: 128 } as const
const HEIGHTS = [0.3, -0.12, 0.55] as const

/* A people that is often at war sets a few guns on every ship, where nothing else is on her side. */
export function guarded(d: Draft): void {
  const [main] = d.bodies
  const taken = [...d.lights.map(({ pane: { x, y, w, h } }) => ({ x0: x - w, x1: x + w, y0: y - h, y1: y + h })), ...d.things.filter(({ z }) => z >= DEPTH.on || z % 10 === 2)]
  const cell = newCell()
  const clad = (x: number, y: number): boolean => {
    main.find(x, y, cell)
    return main.plan.open?.(cell.bay, cell.row) !== true
  }
  const most = 3 + d.folk.whole(90, 0, 1)
  for (let x = main.x0 + 190, n = 0; x < main.x1 - 40 && n < most; x += 12) {
    const r = main.half(x)
    const y = HEIGHTS.map((v) => Math.round(main.middle(x) + v * r)).find((at) => r > 30 && at - ROOM.high > main.topAt(x) + 14 && at + ROOM.high < main.footAt(x) - 4 && clad(x - 14, at) && clad(x + 14, at) && !taken.some((k) => k.x0 < x + 20 && k.x1 > x - ROOM.wide && k.y0 < at + ROOM.high && k.y1 > at - ROOM.high))
    if (y === undefined) {
      continue
    }
    const at = x
    d.put(DEPTH.on + 7, d.when(at), { x0: at - ROOM.wide, x1: at + 18, y0: y - ROOM.high, y1: y + ROOM.high }, (p) => barrels(p, at, y, [38, 11], d.dress.second, d.dress.dyes.mid))
    n++
    x += ROOM.apart
  }
}
