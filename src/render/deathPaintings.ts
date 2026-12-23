import { BAKE_BUDGET_MS, DEATH_SHAPES, FINE_CAP, FINE_PX, LARGE_CAP, PAINTING_CAP, PAINTING_LEVELS, PAINTING_PX, PAINTING_SPAN, PAINTINGS_PER_SHAPE, RANK, YOUNG_ROOM } from './death.constants'
import { DeathCopies } from './deathCopies'
import { stepDetailTile } from './deathDetail'
import type { Paint, Texel } from './deathForms'
import { brushOf, paintTexel } from './deathPaint'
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
  /* A star that has just died waits for it. */
  young: boolean
  /* The last frame a cloud asked for it. */
  asked: number
  /* The fine copy this one is drawn up from. */
  from: PaintingLevel | null
  brush: Paint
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

/* The death paintings on the page: each is painted row by row, inside a small budget a frame, once a star needs it, and kept until its place is needed by another. The fine copies for a close look are painted the same way, and only a few are kept. */
export class DeathPaintings {
  private readonly done = new DeathCopies<Painting>(PAINTING_CAP)
  private readonly fine = new DeathCopies<PaintingLevel>(FINE_CAP)
  private readonly large = new DeathCopies<PaintingLevel>(LARGE_CAP)
  private readonly queue: Job[] = []
  /* Counts the pumps, one a frame. */
  private frame = 0

  get sizes(): { paintings: number; fine: number; large: number; waiting: number } {
    return { paintings: this.done.count, fine: this.fine.count, large: this.large.count, waiting: this.queue.length }
  }

  /* The painting, or null while it is still being made or there is no room for it. `young` is a star that has just died: its painting is made before all others and has room beyond the cap, for its shell stands only for seconds. */
  of(shape: DeathShape, painting: number, young = false): Painting | null {
    const key = keyOf(shape, painting)
    const { level, make } = this.done.ask(key, this.frame, young ? YOUNG_ROOM : 0)
    if (make) {
      this.queue.push(jobOf(key, PAINTING_PX, null))
    }
    if (level === null) {
      const job = this.queue.find((waiting) => waiting.key === key && waiting.size === PAINTING_PX)
      if (job !== undefined) {
        job.asked = this.frame
        job.young ||= young
      }
    }
    return level
  }

  /* The fine copy, or null while it is being made or there is no room for it. */
  fineOf(shape: DeathShape, painting: number): PaintingLevel | null {
    const key = keyOf(shape, painting)
    const { level, make } = this.fine.ask(key, this.frame)
    if (make) {
      this.queue.push(jobOf(key, FINE_PX, null))
    }
    return level
  }

  /* The fine copy at twice its size with its texels blended, so a cloud that fills the view can be read off it texel by texel. */
  largeOf(shape: DeathShape, painting: number): PaintingLevel | null {
    const from = this.fineOf(shape, painting)
    const key = keyOf(shape, painting)
    if (from === null && !this.large.holds(key)) {
      return null
    }
    const { level, make } = this.large.ask(key, this.frame)
    if (make && from !== null) {
      this.queue.push(jobOf(key, from.size * 2, from))
    }
    return level
  }

  /* One frame's share of the work; the tile of threads is made while no cloud waits. */
  pump(budgetMs = BAKE_BUDGET_MS): void {
    this.frame++
    this.dropUnwanted()
    const job = this.next()
    if (job === undefined) {
      stepDetailTile()
      return
    }
    const until = performance.now() + budgetMs
    do {
      if (job.from === null) {
        paintRow(job)
      } else {
        doubleRow(job.from, job)
      }
    } while (job.row < job.size && performance.now() < until)
    if (job.row === job.size) {
      this.queue.splice(this.queue.indexOf(job), 1)
      this.keep(job)
    }
  }

  /* The most urgent job by RANK, the longest waiting first; a cloud in view asks every frame. */
  private next(): Job | undefined {
    const rank = (job: Job): number => {
      if (job.size !== PAINTING_PX) {
        return RANK.copy
      }
      const seen = job.asked >= this.frame - 1
      if (job.young) {
        return seen ? RANK.young : RANK.youngAway
      }
      return seen ? RANK.seen : RANK.away
    }
    return this.queue.reduce<Job | undefined>((best, job) => (best === undefined || rank(job) < rank(best) ? job : best), undefined)
  }

  private dropUnwanted(): void {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const { key, from, size } = this.queue[i]
      if (!(size === PAINTING_PX ? this.done : from === null ? this.fine : this.large).awaits(key)) {
        this.queue.splice(i, 1)
      }
    }
  }

  private keep(job: Job): void {
    const level = { size: job.size, texels: job.texels }
    if (job.from !== null) {
      this.large.keep(job.key, level)
    } else if (job.size === FINE_PX) {
      this.fine.keep(job.key, level)
    } else {
      this.done.keep(job.key, levelsOf(level))
    }
  }
}

function jobOf(key: number, size: number, from: PaintingLevel | null): Job {
  const brush = brushOf(DEATH_SHAPES[Math.floor(key / PAINTINGS_PER_SHAPE)], key % PAINTINGS_PER_SHAPE)
  return { key, young: false, asked: -1, from, brush, size, row: 0, texels: new Uint16Array(size * size) }
}

function keyOf(shape: DeathShape, painting: number): number {
  return DEATH_SHAPES.indexOf(shape) * PAINTINGS_PER_SHAPE + painting
}

/* Two texels of the large copy lie in each of the fine one's, a quarter to each side of its middle; the colour is the nearest's. */
function doubleRow(from: PaintingLevel, job: Job): void {
  const { size, texels } = from
  const near = job.row >> 1
  const other = Math.min(size - 1, Math.max(0, near + ((job.row & 1) === 0 ? -1 : 1)))
  for (let i = 0; i < job.size; i++) {
    const x = i >> 1
    const beside = Math.min(size - 1, Math.max(0, x + ((i & 1) === 0 ? -1 : 1)))
    const own = texels[near * size + x]
    const value = (9 * (own & FULL) + 3 * (texels[near * size + beside] & FULL) + 3 * (texels[other * size + x] & FULL) + (texels[other * size + beside] & FULL)) / 16
    job.texels[job.row * job.size + i] = Math.round(value) | (own & 0xff00)
  }
  job.row++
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
