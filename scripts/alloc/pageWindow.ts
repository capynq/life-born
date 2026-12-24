import type { DevHooks } from '../../src/dev/hooks'
import type { WorldHooks } from '../../src/dev/worldHooks'

/* What the probe reads and writes on the page. Types only: the functions playwright sends to the page must stay self-contained. */
export interface AllocMeter {
  on: boolean
  frames: number
  stamp: number
  busy: number
  grown: number
  used: number
  work: Float64Array
  gap: Float64Array
}

export interface StoreMeter {
  bytes: number
  since: number
  after: number
  sites: Map<string, number>
}

type ProbeHooks = Pick<DevHooks, 'selectGalaxy' | 'selectBody' | 'setSpeed' | 'bodies' | 'cameraState' | 'paceInfo'> & Pick<WorldHooks, 'worlds' | 'selectWorld'>

export type ProbeWindow = Window & typeof globalThis & { __lifeborn: ProbeHooks; __alloc: AllocMeter; __stores: StoreMeter }

export type MeteredPerformance = Performance & { memory: { usedJSHeapSize: number } }
