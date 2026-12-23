import type { Page } from 'playwright-core'

/* Questions on demand for the art probe: a page script rewrites the open asks in the worker's frames, so the card asks what the probe names without waiting for a turning point. Rows are [civ, turning point, cause, years left]. */
export type StagedAsk = readonly [number, number, number, number]

export async function stageAsks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __asks: number[][] | null }
    const Base = window.Worker
    w.__asks = null
    window.Worker = class extends Base {
      constructor(...args: ConstructorParameters<typeof Worker>) {
        super(...args)
        this.addEventListener('message', (event: MessageEvent) => {
          const frame = event.data?.frame ?? event.data
          if (w.__asks !== null && frame?.civAsks instanceof Float64Array) {
            const year = frame.worldYear as number
            frame.civAsks = Float64Array.from(w.__asks.flatMap(([civ, tp, cause, left]) => [civ, tp, cause, year - 1, year + left]))
          }
        })
      }
    }
  })
}

export async function askNow(page: Page, asks: readonly StagedAsk[]): Promise<void> {
  await page.evaluate((rows) => {
    ;(window as unknown as { __asks: number[][] | null }).__asks = rows.map((row) => [...row])
  }, asks)
}
