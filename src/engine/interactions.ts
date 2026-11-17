import type { Bodies } from '../sim/bodies'
import type { Region } from './region'

export type InteractionHandler = (region: Region, i: number, j: number) => void

interface Entry {
  a: number
  b: number
  handler: InteractionHandler
}

export class InteractionTable {
  private stride = 0
  private table: (Entry | undefined)[] = []

  set(kindA: number, kindB: number, handler: InteractionHandler): void {
    const hi = kindA <= kindB ? kindB : kindA
    if (hi >= this.stride) {
      this.grow(hi + 1)
    }
    const lo = kindA <= kindB ? kindA : kindB
    this.table[lo * this.stride + hi] = { a: kindA, b: kindB, handler }
  }

  get(kindA: number, kindB: number): InteractionHandler | undefined {
    return this.entry(kindA, kindB)?.handler
  }

  resolve(region: Region, i: number, j: number): boolean {
    const bodies: Bodies = region.bodies
    const kindI = bodies.kind[i]
    const entry = this.entry(kindI, bodies.kind[j])
    if (!entry) {
      return false
    }
    if (kindI === entry.a) {
      entry.handler(region, i, j)
    } else {
      entry.handler(region, j, i)
    }
    return true
  }

  private entry(kindA: number, kindB: number): Entry | undefined {
    const hi = kindA <= kindB ? kindB : kindA
    if (hi >= this.stride) {
      return undefined
    }
    const lo = kindA <= kindB ? kindA : kindB
    return this.table[lo * this.stride + hi]
  }

  private grow(size: number): void {
    const previous = this.table
    const oldStride = this.stride
    this.stride = size
    this.table = new Array<Entry | undefined>(size * size)
    for (let lo = 0; lo < oldStride; lo++) {
      for (let hi = lo; hi < oldStride; hi++) {
        const entry = previous[lo * oldStride + hi]
        if (entry !== undefined) {
          this.table[lo * size + hi] = entry
        }
      }
    }
  }
}
