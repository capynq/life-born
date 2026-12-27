import type { By } from '../force/force'
import { bayer, hash } from '../base/math'
import type { Screen } from '../base/screen'
import { DEEDS } from '../deeds/deeds.constants'
import type { Deed, Deeds } from '../deeds/deeds'
import type { Bench } from '../hands/bench'
import { PLATES, SHAPES } from '../hands/things/inks.constants'
import { FORE } from '../land/ground/ground.constants'
import type { Cell, Standing } from '../land/here'
import { NearScreen } from '../land/near/nearScreen'
import { spark } from '../land/near/rings'
import { pool } from '../land/view/pool'
import { CHAR, FIRE_INK, ROCK_INK, SCAR } from './danger.constants'
import { NearScar, nearStone } from './view/near/nearScar'

interface Scar extends Cell {
  /* The number of its stone, and what its look is drawn from: the same from every ground it is seen from. */
  readonly id: number
  readonly seed: number
  /* Seconds the stone still glows, and the embers about it. */
  hot: number
  embers: number
  /* As it is seen from near. */
  readonly near: NearScar
}

const idOf = ({ ground: { spot }, col, row }: Pick<Deed, 'ground' | 'col' | 'row'>): number => SCAR.id + (spot * 2048 + row) * 2048 + col

const isOn = ({ w, h }: { w: number; h: number }, { col, row }: Cell): boolean => col >= 0 && row >= 0 && col < w && row < h

const scarOf = (id: number, { col, row }: Cell): Scar => ({ id, seed: col + row, col, row, hot: 0, embers: 0, near: new NearScar(col + row) })

/* Where rocks came down: a burnt hollow each, with the stone of iron in it until he takes it. Kept as deeds. */
export class Scars {
  private list: Scar[] = []

  constructor(private readonly bench: Bench, private readonly deeds: Deeds) {}

  /* Those of the ground he comes to. One he has just seen from the ground beside goes on glowing. */
  arrive(): void {
    const { yard: { key }, here: { ground } } = this.bench
    const were = new Map(this.list.map((k) => [k.id, k]))
    this.list = key === null || ground === null ? [] : this.deeds.at(key, { col: ground.w / 2, row: ground.h / 2 }, ground.w * 2).filter((k) => k.what === 'scar' && isOn(ground, k)).map(({ col, row, deed }) => {
      const id = idOf(deed)
      return { ...(were.get(id) ?? scarOf(id, deed)), col, row }
    })
    this.list.forEach((k) => this.lay(k))
  }

  leave(): void {
    this.list = []
  }

  add(at: Cell, by: By, year: number): void {
    const { yard: { key } } = this.bench
    const [col, row] = [Math.round(at.col), Math.round(at.row)]
    if (key === null) {
      return
    }
    const deed: Deed = { ground: key, col, row, what: 'scar', by, year, size: DEEDS.scar }
    this.deeds.add(deed)
    const scar = { ...scarOf(idOf(deed), deed), hot: SCAR.hot, embers: SCAR.embers }
    this.list.push(scar)
    this.lay(scar)
  }

  /* Its stone, unless it was taken or lies elsewhere by now. */
  private lay({ id, ...at }: Scar): void {
    const { yard: { key, things }, finds } = this.bench
    if (key !== null && !finds.gone(key, id) && !finds.strewn.has(key, id) && !things.some((k) => k.id === id)) {
      things.push({ kind: 'iron', col: at.col, row: at.row, id, shape: PLATES + (id % (SHAPES.length - PLATES)), air: null })
    }
  }

  step(dt: number): void {
    for (const k of this.list) {
      k.hot = Math.max(0, k.hot - dt)
      k.embers = Math.max(0, k.embers - dt)
    }
  }

  private seen(p: Screen): (Scar & { x: number; y: number })[] {
    const { here } = this.bench
    return this.list.map((k) => ({ ...k, x: Math.round(here.x(k.col)), y: Math.round(here.y(k.row, k.col)) })).filter(({ x, y }) => x > -40 && y > -40 && x < p.w + 40 && y < p.h + 40)
  }

  /* On the ground, under all that stands there: a dark hollow, its far rim in shade and its near one lit, and streaks of soot thrown out of it. */
  paint(p: Screen): void {
    for (const { x, y, seed, embers, near } of this.seen(p)) {
      if (p instanceof NearScreen && p.fine > 1) {
        near.paint(p, x, y, embers / SCAR.embers)
        continue
      }
      const { r } = SCAR
      const most = r * 1.9
      for (let j = Math.ceil(-most * FORE); j <= most * FORE; j++) {
        for (let i = Math.ceil(-most); i <= most; i++) {
          const d = Math.hypot(i, j / FORE)
          const a = Math.atan2(j / FORE, i)
          const ray = r * (1.12 + 0.75 * hash(Math.floor(((a + Math.PI) / (Math.PI * 2)) * 17), seed))
          if (d < r * 0.82) {
            /* Embers in its cracks, that go out one by one. */
            const crack = hash(Math.floor((i + 64) / 2) * 7 + Math.floor((j + i * 0.5 + 96) / 2), seed)
            const left = (embers / SCAR.embers) * (1.05 - (d / r) * 0.7)
            const lit = crack < left * 0.55
            p.ink(x + i, y + j, lit ? FIRE_INK[crack < left * 0.14 ? 1 : crack < left * 0.34 ? 2 : 3] : CHAR[d < r * 0.5 ? 0 : 1], lit ? 1 : 0.92)
          } else if (d < r) {
            p.ink(x + i, y + j, j < 0 ? CHAR[0] : [178, 140, 112], j < 0 ? 0.8 : 0.75)
          } else if (d < ray && (1 - (d - r) / (ray - r)) * 0.8 > bayer(i + 64, j + 64)) {
            p.ink(x + i, y + j, CHAR[1], 0.55)
          }
        }
      }
    }
  }

  /* The stone in it, plain to see until he takes it: a lump with hot veins. */
  standing(p: Screen, t: number): Standing[] {
    const { things } = this.bench.yard
    return this.seen(p).filter((k) => k.hot > 0 && things.some((q) => q.id === k.id && q.air === null)).map(({ x, y, row, hot }) => ({ row: row + 0.6, paint: () => stone(p, x, y, Math.min(1, hot / 40), t) }))
  }

  /* The stone glows until it is cold, or gone. */
  glow(p: Screen, t: number): void {
    const { things } = this.bench.yard
    for (const k of this.seen(p)) {
      const { x, y, hot, embers } = k
      const there = things.some((q) => q.id === k.id)
      const f = there ? Math.min(1, hot / 60) : embers / SCAR.embers
      if (f > 0) {
        const breath = 0.8 + 0.2 * Math.sin(t * 2.1)
        pool(p, x, y, 52, FIRE_INK[2], 0.42 * f * breath, 6)
        if (there) {
          p.glow(x, y - 5, 19, FIRE_INK[1], 0.5 * f * breath, 5)
          for (let q = 0; q < 4; q++) {
            const up = (t * 0.32 + q / 4) % 1
            spark(p, x + Math.sin(t * 1.7 + q * 2) * 5, y - 8 - up * 26, FIRE_INK[1], (1 - up) * f)
          }
        }
      }
    }
  }
}

const LUMP = { w: 6, h: 5 } as const

function stone(p: Screen, x: number, y: number, f: number, t: number): void {
  if (p instanceof NearScreen && p.fine > 1) {
    nearStone(p, x, y, f, t)
    return
  }
  for (let j = -LUMP.h; j <= 2; j++) {
    for (let i = -LUMP.w; i <= LUMP.w; i++) {
      const d = Math.hypot(i / LUMP.w, (j + 1.5) / (LUMP.h - 0.5)) + (hash(i + 20, j + 20) - 0.5) * 0.14
      if (d < 1) {
        const vein = Math.abs(Math.sin(i * 0.9 + j * 1.4 + Math.sin(j * 2.1))) < 0.34 * f
        const beat = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 0.4)
        p.ink(x + i, y + j, vein ? FIRE_INK[beat > 0.5 ? 0 : 1] : d > 0.78 ? (j < -1 ? FIRE_INK[2] : ROCK_INK[3]) : ROCK_INK[i - j > 1 ? 1 : 2])
      }
    }
  }
}
