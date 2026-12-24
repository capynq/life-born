import { galaxyRowsOf } from '../features/galaxyRecords/frame'
import type { Camera } from '../render/camera'
import { planetAnchorInto } from '../render/planetGeometry'
import { shownPlanetPx } from '../render/worldWear/wornSize'
import { farZoomOf } from '../render/sceneMath'
import type { CivScene } from '../render/territoryScene'
import { holdsSwarm, swarmBasePx, swarmRadiusPx } from '../render/swarmSize'
import { isPresent } from '../systems/slots'
import type { CivLayer } from './civLayer'
import type { TickContext } from './tickContext'
import type { WorldLookup } from './worldLookup'
import { zoomBands, type Bands } from './zoomLadder'

export interface CivSceneOpts {
  /* The civilisations view (V) is on. */
  view: boolean
  /* Reduced motion: the traffic and a civil war's sparks hold still. */
  still: boolean
  /* The slot reading: a ring or label goes only round a planet that is there now; and the host's worlds and pair, for the size of its swarm's plates. */
  lookup: Pick<WorldLookup, 'slotAt' | 'hostAt' | 'hostAged' | 'discPx'>
  /* A world's globe as it stands, for the ground its ferries come down to. */
  rigAt: CivScene['rigAt']
}

const anchor = { x: 0, y: 0 }

/* The zoom bands the civ layer draws by: `far` near 1 at map zoom (stars folded into galaxy glows), `system` near 1 at system view. */
export function civBands(camera: Camera, galaxies: TickContext['galaxiesImaged']): Bands {
  return zoomBands(camera.zoom, farZoomOf(galaxies))
}

/* The tick's civ scene (DrawPhase.compose): the zoom bands as the scene draws them, map (stars folded into galaxy glows) and system view, the selected body, and where a world sits on screen at system zoom. */
export function civSceneOf(civs: Pick<CivLayer, 'scene'>, c: TickContext, camera: Camera, opts: CivSceneOpts): CivScene | undefined {
  if (c.frame === null || c.epoch !== 'cosmos') {
    return undefined
  }
  const { far, system } = civBands(camera, c.galaxiesImaged)
  const view = c.view
  const frame = c.frame
  const worldAt = (index: number, slot: number): { x: number; y: number; r: number } | null => {
    const reading = opts.lookup.slotAt(frame, index, slot)
    if (!isPresent(reading) || reading.planet === undefined || index >= view.count) {
      return null
    }
    planetAnchorInto(anchor, camera.worldToScreenX(view.x[index]), camera.worldToScreenY(view.y[index]), camera.zoom, reading.planet, c.systemTime)
    return { x: anchor.x, y: anchor.y, r: shownPlanetPx(opts.lookup.hostAt(frame, index), reading.planet, camera.zoom) }
  }
  const plateAt = (index: number): number => {
    if (index < 0 || index >= view.count || !holdsSwarm(frame.kind[index])) {
      return 0
    }
    const { pair } = opts.lookup.hostAged(frame, index)
    return swarmRadiusPx({ radius: view.radius[index], base: swarmBasePx(frame.kind[index], frame.flags[index], pair, frame.life[index]), spec: system > 0 ? opts.lookup.hostAt(frame, index) : null, pair }, camera.zoom, system)
  }
  const scene = civs.scene({ view, camera, at: c.realTime, far, system, selected: c.index, hovered: c.hoverIndex, galaxies: c.galaxiesImaged, records: galaxyRowsOf(frame.galaxies), civView: opts.view, still: opts.still, worldAt, plateAt, discAt: (index) => opts.lookup.discPx(view, index, camera.zoom) })
  if (scene === null) {
    return undefined
  }
  scene.rigAt = opts.rigAt
  return scene
}
