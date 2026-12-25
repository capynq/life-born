import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Cell, Here } from '../here'
import { LASTS } from '../land.constants'

interface Track extends Cell {
  age: number
}

const PRINT: RGB = [60, 36, 30]
const RING: RGB = [222, 240, 248]
const TURNS = 44

/* What boots leave: prints on dry ground, rings on water. */
export class Tracks {
  private readonly prints: Track[] = []
  private readonly rings: Track[] = []

  clear(): void {
    this.prints.length = 0
    this.rings.length = 0
  }

  print(col: number, row: number): void {
    this.prints.push({ col, row, age: 0 })
    if (this.prints.length > LASTS.prints) {
      this.prints.shift()
    }
  }

  /* The prints of his boots that are still to be seen. */
  get steps(): readonly Cell[] {
    return this.prints
  }

  ring(col: number, row: number): void {
    this.rings.push({ col, row, age: 0 })
  }

  step(dt: number): void {
    age(this.prints, LASTS.print, dt)
    age(this.rings, LASTS.ring, dt)
  }

  paint(p: Screen, here: Here): void {
    for (const k of this.prints) {
      if (here.wet(k.col, k.row) === 0) {
        const a = (1 - k.age / LASTS.print) * 0.4
        const x = Math.round(here.x(k.col))
        const y = Math.round(here.y(k.row, k.col))
        p.ink(x, y, PRINT, a)
        p.ink(x + 1, y, PRINT, a)
      }
    }
    for (const k of this.rings) {
      const f = k.age / LASTS.ring
      const r = 3 + f * 13
      for (let a = 0; a < TURNS; a++) {
        const col = k.col + Math.cos(a / 7) * r
        const row = k.row + Math.sin(a / 7) * r * 0.6
        if (here.wet(col, row) > 0) {
          p.ink(here.x(col), here.y(row, col), RING, (1 - f) * 0.5)
        }
      }
    }
  }
}

function age(list: Track[], most: number, dt: number): void {
  for (const k of list) {
    k.age += dt
  }
  while (list.length > 0 && list[0].age > most) {
    list.shift()
  }
}
