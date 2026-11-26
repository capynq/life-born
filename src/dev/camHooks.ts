import { ART_SCALE } from '../config'
import type { Camera } from '../render/camera'
import { bodyRadiusPx, type CloseBody } from '../render/closeup'
import type { CloseScene } from '../render/closeScene'
import { nearImage } from '../render/period'
import { MOON_DOT_PX, moonAnchorInto, moonBoundPx, moonDrawPx, moonOrbitsBlendPx, moonVisible, planetAnchorInto, planetRadiusPx, type Point } from '../render/planets'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { CameraControl } from '../app/cameraControl'
import type { CloseUp } from '../app/closeUp'
import type { FrameIntake } from '../app/frameIntake'
import type { SelectionControl } from '../app/selectionControl'
import type { WorldLookup } from '../app/worldLookup'

export interface CamHookPorts {
  camera: Camera
  cam: CameraControl
  closeUp: CloseUp
  intake: Pick<FrameIntake, 'drawn'>
  lookup: WorldLookup
  selection: SelectionView
  selector: SelectionControl
}

export interface DrawnBody {
  x: number
  y: number
  r: number | null
  src: 'close' | 'self' | 'map' | 'none'
  layer: number | null
}

export interface CamLogEntry {
  t: number
  zoom: number
  maxZoom: number
  x: number
  y: number
  sel: CloseBody | null
  subject: CloseBody | null
  flight: string | null
  glide: boolean
  scene: string | null
  bodies: DrawnBody[]
}

export interface CamHooks {
  camWatch(bodies: CloseBody[]): void
  camLogStart(limit?: number): void
  camLogTake(): CamLogEntry[]
  camDrawn(b: CloseBody): DrawnBody
  camBusy(): boolean
  camReset(starId: number): boolean
  camSuns(): { x: number; y: number; r: number; id: number; alpha: number }[]
  camSystem(starId: number): { index: number; composition: string; radiusEarth: number; moons: number; present: boolean }[]
}

const NONE: DrawnBody = { x: NaN, y: NaN, r: null, src: 'none', layer: null }

/* Dev only: where each watched body was drawn on every frame (close-scene actor, the body's own close-up, or the map), read at the moment the frame's scene is noted as shown, with the camera pose that drew it. For the scripted camera probe. */
export function installCamHooks(p: CamHookPorts): void {
  const at: Point = { x: 0, y: 0 }
  const moonAt: Point = { x: 0, y: 0 }
  const orbits: number[] = []
  let watched: CloseBody[] = []
  let log: CamLogEntry[] | null = null
  let cap = 4000
  let shown: CloseScene | null = null

  /* The map's own geometry, as drawSystemFront and drawMoons place a planet and its moons around the star's screen point; a moon's orbit blends from the system layout to the world layout below Z0. */
  const mapOf = (b: CloseBody): DrawnBody => {
    const drawn = p.intake.drawn
    const i = drawn === null ? -1 : indexOfId(drawn.pick.id, drawn.pick.count, b.starId)
    if (drawn === null || i < 0) {
      return NONE
    }
    const period = p.camera.period
    const zoom = p.camera.zoom
    const sx = p.camera.worldToScreenX(nearImage(drawn.pick.x[i], p.camera.x, period))
    const sy = p.camera.worldToScreenY(nearImage(drawn.pick.y[i], p.camera.y, period))
    if (b.planetIndex === null) {
      return { x: sx * ART_SCALE, y: sy * ART_SCALE, r: null, src: 'map', layer: null }
    }
    const spec = p.lookup.systemAround(b.starId)
    const planet = spec.planets[b.planetIndex]
    if (planet === undefined || p.lookup.slotOfStar(b.starId, b.planetIndex).state !== 'present') {
      return NONE
    }
    planetAnchorInto(at, sx, sy, zoom, planet, drawn.systemTime)
    const base = planetRadiusPx(planet.radiusEarth)
    const r = bodyRadiusPx(base, zoom)
    const moon = b.moonIndex === null ? undefined : planet.moons[b.moonIndex]
    if (moon === undefined || b.moonIndex === null) {
      return { x: at.x * ART_SCALE, y: at.y * ART_SCALE, r: r * ART_SCALE, src: 'map', layer: null }
    }
    const orbit = moonOrbitsBlendPx(r, planet, moonBoundPx(spec, b.planetIndex, zoom), zoom, orbits)[b.moonIndex]
    if (!moonVisible(orbit)) {
      return NONE
    }
    moonAnchorInto(moonAt, at.x, at.y, orbit, moon, drawn.systemTime)
    return { x: moonAt.x * ART_SCALE, y: moonAt.y * ART_SCALE, r: Math.max(MOON_DOT_PX, moonDrawPx(base, moon, planet.radiusEarth, zoom)) * ART_SCALE, src: 'map', layer: null }
  }

  const drawnOf = (b: CloseBody): DrawnBody => {
    const scene = shown
    if (scene !== null && scene.starId === b.starId) {
      if (b.planetIndex === null && scene.self !== undefined && scene.planetIndex === null) {
        return { x: scene.self.cx * ART_SCALE, y: scene.self.cy * ART_SCALE, r: scene.self.r * ART_SCALE, src: 'self', layer: null }
      }
      const actor = scene.actors.find((a) => a.planetIndex === b.planetIndex && a.moonIndex === b.moonIndex)
      if (actor !== undefined) {
        return { x: actor.sx * ART_SCALE, y: actor.sy * ART_SCALE, r: actor.r * ART_SCALE, src: 'close', layer: actor.layer }
      }
    }
    return mapOf(b)
  }

  const original = p.closeUp.noteShown.bind(p.closeUp)
  p.closeUp.noteShown = (scene: CloseScene | null): void => {
    original(scene)
    shown = scene
    if (log === null || log.length >= cap) {
      return
    }
    const frame = p.intake.drawn
    log.push({
      t: performance.now(),
      zoom: p.camera.zoom,
      maxZoom: p.camera.maxZoom,
      x: p.camera.x,
      y: p.camera.y,
      sel: p.selector.bodyOfSelection() ?? (p.selection.id === null ? null : { starId: p.selection.id, planetIndex: null, moonIndex: null }),
      subject: p.closeUp.subject(),
      flight: p.cam.job === null ? null : p.cam.job.arrive,
      glide: p.closeUp.glide.active,
      scene: scene === null ? null : `${scene.starId}:${scene.planetIndex}:${scene.moonIndex}`,
      bodies: frame === null || indexOfId(frame.pick.id, frame.pick.count, watched[0]?.starId ?? -1) < 0 ? watched.map(() => NONE) : watched.map(drawnOf),
    })
  }

  const hooks: CamHooks = {
    camWatch: (bodies) => {
      watched = bodies.map((b) => ({ ...b }))
    },
    camLogStart: (limit = 4000) => {
      cap = limit
      log = []
    },
    camLogTake: () => {
      const out = log ?? []
      log = null
      return out
    },
    camDrawn: (b) => drawnOf(b),
    camReset: (starId) => {
      const drawn = p.intake.drawn
      const i = drawn === null ? -1 : indexOfId(drawn.pick.id, drawn.pick.count, starId)
      if (drawn === null || i < 0) {
        return false
      }
      p.cam.cancelMotion()
      p.closeUp.dropLock()
      p.selector.clear('probe')
      p.selector.selectStar(starId)
      p.selector.setFollowing(true)
      p.closeUp.syncMaxZoom()
      p.camera.place(nearImage(drawn.pick.x[i], p.camera.x, p.camera.period), nearImage(drawn.pick.y[i], p.camera.y, p.camera.period), p.camera.systemFrameZoom(p.lookup.systemAround(starId)))
      return true
    },
    camBusy: () => p.cam.job !== null || p.closeUp.glide.active,
    camSuns: () => (shown?.suns ?? []).map((sun) => ({ x: sun.x * ART_SCALE, y: sun.y * ART_SCALE, r: sun.radius * ART_SCALE, id: sun.id, alpha: sun.alpha ?? 1 })),
    camSystem: (starId) =>
      p.lookup.systemAround(starId).planets.map((planet, index) => ({ index, composition: planet.composition, radiusEarth: planet.radiusEarth, moons: planet.moons.length, present: p.lookup.slotOfStar(starId, index).state === 'present' })),
  }
  Object.assign((window as Window & { __lifeborn?: object }).__lifeborn ?? {}, hooks)
}
