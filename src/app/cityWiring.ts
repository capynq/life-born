import { ART_SCALE } from '../config'
import type { FrameData } from '../worker/protocol'
import { CitySurface } from './citySurface'
import type { WorldLookup } from './worldLookup'
import type { WorldViews } from './worldViews'

/* The surface level, wired (main.ts): the camera's zoom and cap, the watched world's views, the lookup's systems, the clock's run state and the game canvas it lays its picture after. */
export function citySurfaceFor(seed: number, client: { readonly latest: FrameData | null }, views: WorldViews, lookup: Pick<WorldLookup, 'systemIdOfBody'>, camera: { readonly zoom: number; readonly maxZoom: number; readonly covered: number }, canvas: HTMLCanvasElement): CitySurface {
  return new CitySurface({
    seed,
    camera,
    views,
    placeOf: (starId, slot) => ({ sysId: lookup.systemIdOfBody(starId), slot }),
    running: () => (client.latest?.speed ?? 0) > 0,
    mount: () => canvas,
    viewport: () => ({ w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1, free: window.innerHeight - camera.covered * ART_SCALE }),
  })
}
