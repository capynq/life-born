import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Cell, Here } from '../here'
import { LASTS } from '../land.constants'
import { paintSoak, type Soak } from './soak'

interface Track extends Cell {
  age: number
}

const PRINT: RGB = [60, 36, 30]
const RING: RGB = [222, 240, 248]
const TURNS = 44

/* What is left on the ground: prints of boots where it is dry, rings on water, and the wet where some was poured. */
export class Tracks {
  private readonly prints: Track[] = []
  private readonly rings: Track[] = []
  private readonly soaks: Soak[] = []

  clear(): void {
    this.prints.length = 0
    this.rings.length = 0
    this.soaks.length = 0
  }

  carry(by: Cell): void {
    for (const k of [...this.prints, ...this.rings, ...this.soaks]) {
      k.col -= by.col
      k.row -= by.row
    }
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

  soak(col: number, row: number, green: boolean): void {
    this.soaks.push({ col, row, green, age: 0 })
  }

  step(dt: number): void {
    age(this.prints, LASTS.print, dt)
    age(this.rings, LASTS.ring, dt)
    age(this.soaks, LASTS.soak, dt)
  }

  paint(p: Screen, here: Here): void {
    this.soaks.forEach((k) => paintSoak(p, here, k))
    for (const k of this.prints) {
      if (here.wet(k.col, k.row) === 0) {
        const a = (1 - k.age / LASTS.print) * 0.4
        const x = Math.round(here.x(k.col))
        const y = Math.round(here.y(k.row, k.col))
        p.spread(x, y, x + 1, y, a, (X, Y) => ((X - x - 0.5) ** 2 + ((Y - y) / 0.5) ** 2 < 1 ? PRINT : null))
      }
    }
    for (const k of this.rings) {
      const f = k.age / LASTS.ring
      const r = 3 + f * 13
      if (p.fine > 1) {
        fineRing(p, here, k, r, (1 - f) * 0.5)
        continue
      }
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

/* The same ring without gaps, a line that thins out as it runs. */
function fineRing(p: Screen, here: Here, { col, row }: Cell, r: number, a: number): void {
  const x = here.x(col)
  const y = here.y(row, col)
  p.spread(x - r - 1, y - r * 0.6 - 1, x + r + 1, y + r * 0.6 + 1, a, (X, Y) => {
    const off = Math.abs(Math.hypot(X - x, (Y - y) / 0.6) - r)
    return off < 0.42 && here.wet(col + X - x, row + Y - y) > 0 ? RING : null
  })
}

function age(list: Track[], most: number, dt: number): void {
  for (const k of list) {
    k.age += dt
  }
  while (list.length > 0 && list[0].age > most) {
    list.shift()
  }
}
