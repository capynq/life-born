import type { Bodies } from '../sim/bodies'
import type { Region } from './region'

export type InteractionHandler = (region: Region, i: number, j: number) => void

interface Entry {
  a: number
  b: number
  handler: InteractionHandler
}

export class InteractionTable {
  private readonly entries = new Map<string, Entry>()

  set(kindA: number, kindB: number, handler: InteractionHandler): void {
    this.entries.set(InteractionTable.key(kindA, kindB), { a: kindA, b: kindB, handler })
  }

  get(kindA: number, kindB: number): InteractionHandler | undefined {
    return this.entries.get(InteractionTable.key(kindA, kindB))?.handler
  }

  resolve(region: Region, i: number, j: number): boolean {
    const bodies: Bodies = region.bodies
    const entry = this.entries.get(InteractionTable.key(bodies.kind[i], bodies.kind[j]))
    if (!entry) {
      return false
    }
    if (bodies.kind[i] === entry.a) {
      entry.handler(region, i, j)
    } else {
      entry.handler(region, j, i)
    }
    return true
  }

  private static key(kindA: number, kindB: number): string {
    return kindA <= kindB ? `${kindA}:${kindB}` : `${kindB}:${kindA}`
  }
}
