import { describe, expect, test } from 'bun:test'
import { bakedFirst } from '../src/app/bangBake'
import { LOAD_BAKE_MS } from '../src/app/bangBake.constants'
import type { BootPlan } from '../src/save/boot'

const SLICES = 21

/* A page of its own whose timers never fire, as good as a throttled tab's. */
async function withPage(hidden: boolean, run: (page: { hidden: boolean; change(): void }) => Promise<void>): Promise<void> {
  const g = globalThis as unknown as Record<'document' | 'location' | 'setTimeout' | 'clearTimeout', unknown>
  const held = { document: g.document, location: g.location, setTimeout: g.setTimeout, clearTimeout: g.clearTimeout }
  const heard = new Set<() => void>()
  const page = {
    hidden,
    change: (): void => [...heard].forEach((act) => act()),
    addEventListener: (_: string, act: () => void): void => void heard.add(act),
    removeEventListener: (_: string, act: () => void): void => void heard.delete(act),
  }
  g.document = page
  g.location = { search: '?autobang' }
  g.setTimeout = () => 0
  g.clearTimeout = () => {}
  try {
    await run(page)
    expect(heard.size).toBe(0)
  } finally {
    Object.assign(g, held)
  }
}

function slowTiles(): { whole: boolean; step(budget?: number): boolean } {
  let left = SLICES
  return {
    get whole() {
      return left === 0
    },
    step(budget = Number.POSITIVE_INFINITY) {
      left = budget === LOAD_BAKE_MS ? left - 1 : 0
      return left === 0
    },
  }
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve()
  }
}

function starting() {
  const count = { started: 0, failed: 0 }
  const tiles = slowTiles()
  const go = bakedFirst(
    () => void count.started++,
    () => void count.failed++,
    tiles,
  )
  return { count, tiles, go: () => go({ kind: 'fresh' } as unknown as BootPlan, { mode: 'explore', store: null, notice: null }) }
}

describe('the plasma baked before the game in a hidden tab', () => {
  test('is made in one go, with no timer to wait for', () =>
    withPage(true, async () => {
      const { count, go } = starting()
      go()
      await microtasks()
      expect(count).toEqual({ started: 1, failed: 0 })
    }))

  test('is finished at once when the tab is hidden half way', () =>
    withPage(false, async (page) => {
      const { count, tiles, go } = starting()
      go()
      await microtasks()
      expect([count.started, tiles.whole]).toEqual([0, false])
      page.hidden = true
      page.change()
      await microtasks()
      expect(count).toEqual({ started: 1, failed: 0 })
    }))
})
