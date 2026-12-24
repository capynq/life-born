import { OWN_PART } from './way.constants'

/* Something that runs between two places and is there in part while it comes or goes: a road from town to town, the front of two countries. */
export interface Line {
  a: number
  b: number
}

export interface ShownLine<T extends Line> {
  item: T
  /* The part of it that is there, from `a` when `ahead`, else from `b`. */
  share: number
  ahead: boolean
}

export const WHOLE_LINE = <T extends Line>(item: T): ShownLine<T> => ({ item, share: 1, ahead: true })

interface Moving<T extends Line> extends ShownLine<T> {
  from: number
  to: number
  start: number
  end: number
}

const keyOf = (line: Line): number => Math.min(line.a, line.b) * 65536 + Math.max(line.a, line.b)

/* The part of a way that is done at a time. */
export function doneAt(start: number, end: number, now: number): number {
  return now >= end ? 1 : now <= start ? 0 : (now - start) / (end - start)
}

/* When the i-th of n takes its turn in a change that begins now. */
export function turnOf(i: number, n: number, now: number, span: number): { start: number; end: number } {
  const start = now + (n > 1 ? (span * (1 - OWN_PART) * i) / (n - 1) : 0)
  return { start, end: start + span * OWN_PART }
}

/* Lines that grow from a place already joined to the next one, one after another, and draw back when they are gone. One that is known again before it is gone turns round where it is. */
export class LineWay<T extends Line> {
  private readonly lines = new Map<number, Moving<T>>()
  moving = false

  get shown(): Iterable<ShownLine<T>> {
    return this.lines.values()
  }

  settle(items: readonly T[]): void {
    this.lines.clear()
    this.moving = false
    for (const item of items) {
      this.lines.set(keyOf(item), { item, share: 1, ahead: true, from: 1, to: 1, start: 0, end: 0 })
    }
  }

  feed(items: readonly T[], now: number, span: number): void {
    const known = new Map(items.map((item) => [keyOf(item), item]))
    const gone = [...this.lines].filter(([key, line]) => line.to === 1 && !known.has(key)).map(([, line]) => line)
    gone.forEach((line, i) => Object.assign(line, { from: line.share, to: 0 }, turnOf(i, gone.length, now, span)))
    const joined = new Set<number>()
    for (const [key, line] of this.lines) {
      const item = known.get(key)
      if (item !== undefined) {
        const same = item.a === line.item.a
        line.item = item
        line.ahead = same ? line.ahead : !line.ahead
      }
      if (line.to === 1) {
        joined.add(line.item.a).add(line.item.b)
      }
    }
    const fresh = this.inTurn([...known].filter(([key]) => this.lines.get(key)?.to !== 1), joined)
    fresh.forEach(({ key, item, ahead }, i) => {
      const line = this.lines.get(key)
      this.lines.set(key, { item, share: line?.share ?? 0, ahead: line?.ahead ?? ahead, from: line?.share ?? 0, to: 1, ...turnOf(i, fresh.length, now, span) })
    })
    this.moving ||= gone.length + fresh.length > 0
  }

  /* From the places already joined outward, each from its joined end. */
  private inTurn(fresh: [number, T][], joined: Set<number>): { key: number; item: T; ahead: boolean }[] {
    const out: { key: number; item: T; ahead: boolean }[] = []
    let left = fresh
    while (left.length > 0) {
      const next = left.filter(([, item]) => joined.has(item.a) || joined.has(item.b))
      const now = next.length > 0 ? next : left.slice(0, 1)
      const taken = new Set(now)
      for (const [key, item] of now) {
        out.push({ key, item, ahead: joined.has(item.a) || !joined.has(item.b) })
      }
      for (const [, item] of now) {
        joined.add(item.a).add(item.b)
      }
      left = left.filter((entry) => !taken.has(entry))
    }
    return out
  }

  step(now: number): void {
    if (!this.moving) {
      return
    }
    this.moving = false
    for (const [key, line] of this.lines) {
      line.share = line.from + (line.to - line.from) * doneAt(line.start, line.end, now)
      if (line.share !== line.to) {
        this.moving = true
      } else if (line.to === 0) {
        this.lines.delete(key)
      }
    }
  }
}
