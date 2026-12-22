import { BAKE_BUDGET_MS, DEATH_SHAPES, FINE_CAP, FINE_PX, PAINTING_LEVELS, PAINTING_PX, PAINTING_SPAN, PAINTINGS_PER_SHAPE, WARM_BUDGET_MS } from './death.constants'
import { brushOf, paintTexel, type Brush, type Texel } from './deathPaint'
import type { DeathShape } from './deathShape'

/* One size of a painting: value in the low byte, colour ramp in the high one. */
export interface PaintingLevel {
  size: number
  texels: Uint16Array
}

/* The painting at 128 px and its halves down to 16, largest first. */
export type Painting = readonly PaintingLevel[]

interface Job {
  key: number
  fine: boolean
  /* A cloud on the page waits for it. */
  wanted: boolean
  brush: Brush
  size: number
  row: number
  texels: Uint16Array
}

const FULL = 255
const texel: Texel = { value: 0, hue: 0 }

/* Threads finer than a pixel would only sparkle, so the smaller copies are made once: each block's mean with a share of its strongest texel, which names the colour. */
function halved(from: PaintingLevel): PaintingLevel {
  const size = from.size >> 1
  const texels = new Uint16Array(size * size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const at = j * 2 * from.size + i * 2
      const block = [from.texels[at], from.texels[at + 1], from.texels[at + from.size], from.texels[at + from.size + 1]]
      let sum = 0
      let top = block[0]
      for (const t of block) {
        sum += t & FULL
        top = (t & FULL) > (top & FULL) ? t : top
      }
      texels[j * size + i] = Math.round((sum / 4 + (top & FULL)) / 2) | (top & 0xff00)
    }
  }
  return { size, texels }
}

function levelsOf(top: PaintingLevel): Painting {
  const levels = [top]
  while (levels.length < PAINTING_LEVELS) {
    levels.push(halved(levels[levels.length - 1]))
  }
  return levels
}

/* The set of death paintings: a few per shape, painted row by row inside a small budget each frame, the ones a death waits for first and the rest quietly after, and kept for the life of the page. The fine copies for a close look are painted on demand and only the last few are kept. */
export class DeathPaintings {
  private readonly done = new Map<number, Painting>()
  private readonly fine = new Map<number, PaintingLevel>()
  private readonly queue: Job[] = []
  private warmNext = 0

  get sizes(): { paintings: number; fine: number; waiting: number } {
    return { paintings: this.done.size, fine: this.fine.size, waiting: this.queue.length }
  }

  /* The painting, or null while it is still being made; asking for it moves it to the front. */
  of(shape: DeathShape, painting: number): Painting | null {
    const key = keyOf(shape, painting)
    const ready = this.done.get(key)
    if (ready !== undefined) {
      return ready
    }
    this.ask(key, false, true)
    return null
  }

  fineOf(shape: DeathShape, painting: number): PaintingLevel | null {
    const key = keyOf(shape, painting)
    const ready = this.fine.get(key)
    if (ready === undefined) {
      this.ask(key, true, false)
      return null
    }
    this.fine.delete(key)
    this.fine.set(key, ready)
    return ready
  }

  /* One frame's share of the work: more while a cloud waits for the painting in hand than for the quiet rest. */
  pump(budgetMs?: number): void {
    const total = DEATH_SHAPES.length * PAINTINGS_PER_SHAPE
    while (this.queue.length === 0 && this.warmNext < total) {
      this.ask(this.warmNext++, false, false)
    }
    const job = this.queue[0]
    if (job === undefined) {
      return
    }
    const until = performance.now() + (budgetMs ?? (job.wanted ? BAKE_BUDGET_MS : WARM_BUDGET_MS))
    do {
      paintRow(job)
    } while (job.row < job.size && performance.now() < until)
    if (job.row === job.size) {
      this.queue.splice(this.queue.indexOf(job), 1)
      this.keep(job)
    }
  }

  private ask(key: number, fine: boolean, wanted: boolean): void {
    if (!fine && this.done.has(key)) {
      return
    }
    const waiting = this.queue.findIndex((job) => job.key === key && job.fine === fine)
    if (waiting >= 0) {
      const job = this.queue[waiting]
      if (wanted && !job.wanted) {
        job.wanted = true
        this.queue.unshift(...this.queue.splice(waiting, 1))
      }
      return
    }
    const size = fine ? FINE_PX : PAINTING_PX
    const brush = brushOf(DEATH_SHAPES[Math.floor(key / PAINTINGS_PER_SHAPE)], key % PAINTINGS_PER_SHAPE, PAINTINGS_PER_SHAPE)
    const job: Job = { key, fine, wanted, brush, size, row: 0, texels: new Uint16Array(size * size) }
    if (wanted) {
      this.queue.unshift(job)
    } else {
      this.queue.push(job)
    }
  }

  private keep(job: Job): void {
    const level = { size: job.size, texels: job.texels }
    if (!job.fine) {
      this.done.set(job.key, levelsOf(level))
      return
    }
    this.fine.set(job.key, level)
    if (this.fine.size > FINE_CAP) {
      for (const oldest of this.fine.keys()) {
        this.fine.delete(oldest)
        break
      }
    }
  }
}

function keyOf(shape: DeathShape, painting: number): number {
  return DEATH_SHAPES.indexOf(shape) * PAINTINGS_PER_SHAPE + painting
}

function paintRow(job: Job): void {
  const { size, row, brush, texels } = job
  const scale = PAINTING_SPAN / size
  const y = (row + 0.5) * scale - PAINTING_SPAN / 2
  for (let i = 0; i < size; i++) {
    paintTexel(texel, brush, (i + 0.5) * scale - PAINTING_SPAN / 2, y)
    texels[row * size + i] = Math.round(texel.value * FULL) | (texel.hue << 8)
  }
  job.row++
}
