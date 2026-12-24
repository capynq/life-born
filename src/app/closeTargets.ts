import { FAMILY_RADIUS_MIN_PX, Z0, bodyRadiusPx, closeFrameZoom, familyZoom, lockedMaxZoom, moonBasePx, type CloseBody, type CloseTarget } from '../render/closeup'
import type { Camera } from '../render/camera'
import { discRatioAt } from '../render/birthDisc/discEdges'
import { closeMoonPathsPx } from '../render/moonLayout'
import { planetRadiusPx } from '../render/planets'
import { shownPlanetPx } from '../render/worldWear/wornSize'
import type { PlanetSpec, SystemSpec } from '../systems'
import { ringSpecFor } from '../surface/rings'
import { cometBasePx } from '../render/cometBody'
import { indexOfId } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { SelectionControl } from './selectionControl'
import type { SelfClose } from './closeSelf'
import type { WorldLookup } from './worldLookup'

const SELF_UNPIN_SHARE = 0.8

export interface CloseTargetsDeps {
  client: Pick<SimClient, 'latest'>
  camera: Camera
  selector: SelectionControl
  lookup: WorldLookup
  self: Pick<SelfClose, 'targetAt'>
  artW: () => number
  artH: () => number
}

/* How big a planet or moon is on screen and so how far the close-up may zoom: the closest stop (locked), the family stop that shows its moons, and the radius the view turns around. */
export class CloseTargets {
  private readonly moonOrbits: number[] = []
  private readonly d: CloseTargetsDeps

  constructor(deps: CloseTargetsDeps) {
    this.d = deps
  }

  targetOf(b: CloseBody): CloseTarget | null {
    const { client, lookup } = this.d
    const frame = client.latest
    const at = frame ? indexOfId(frame.id, frame.count, b.starId) : -1
    if (b.comet !== undefined) {
      const item = lookup.comets(b.comet)
      return item === undefined ? null : { basePx: cometBasePx(item.sizeKm), ringOuter: 0 }
    }
    if (b.planetIndex === null) {
      return frame && at >= 0 ? this.d.self.targetAt(frame, at, b.sun) : null
    }
    const world = this.worldOf(b)
    if (!frame || at < 0 || world === null) {
      return null
    }
    const { spec, planet } = world
    const base = planetRadiusPx(planet.radiusEarth)
    if (b.moonIndex !== null) {
      const moon = planet.moons[b.moonIndex]
      return moon === undefined ? null : { basePx: moonBasePx(base, moon.radiusEarth, planet.radiusEarth), ringOuter: 0 }
    }
    const ring = ringSpecFor(planet, lookup.worldStateOf(planet, frame, at).cls)
    return { basePx: base, ringOuter: Math.max(ring?.outer ?? 0, discRatioAt(spec, planet, Z0)) }
  }

  radius(): number {
    const b = this.d.selector.bodyOfSelection()
    return b === null ? 0 : (this.drawnPx(b) ?? 0)
  }

  private worldOf(b: CloseBody): { spec: SystemSpec; planet: PlanetSpec } | null {
    if (b.planetIndex === null) {
      return null
    }
    const spec = this.d.lookup.systemAround(b.starId)
    const planet = spec.planets[b.planetIndex]
    return planet === undefined ? null : { spec, planet }
  }

  /* The radius a body is drawn at now, or null for one that is gone. */
  drawnPx(b: CloseBody): number | null {
    const { zoom } = this.d.camera
    const target = this.targetOf(b)
    if (target === null) {
      return null
    }
    const world = b.moonIndex !== null || b.comet !== undefined ? null : this.worldOf(b)
    return world === null ? bodyRadiusPx(target.basePx, zoom) : shownPlanetPx(world.spec, world.planet, zoom)
  }

  maxOf(b: CloseBody): number {
    return lockedMaxZoom(this.targetOf(b), this.d.artW(), this.d.artH())
  }

  /* The cap the camera holds. A card lowers it with the free height, but a zoom reached without the card stands: a cover alone never moves the zoom. */
  capOf(b: CloseBody): number {
    const cap = this.maxOf(b)
    const covered = this.d.camera.covered
    return covered > 0 ? Math.max(cap, Math.min(this.d.camera.zoom, lockedMaxZoom(this.targetOf(b), this.d.artW(), this.d.artH() + covered))) : cap
  }

  /* Where Enter frames the body: its fill size, short of the wheel's deeper cap. */
  frameOf(b: CloseBody): number {
    const target = this.targetOf(b)
    return target === null ? Z0 : closeFrameZoom(target, this.d.artW(), this.d.artH())
  }

  familyZoomOf(b: CloseBody): number {
    if (b.planetIndex === null || b.comet !== undefined) {
      return this.frameOf(b) * SELF_UNPIN_SHARE
    }
    const world = this.worldOf(b)
    if (world === null) {
      return Z0
    }
    const { spec, planet } = world
    const base = planetRadiusPx(planet.radiusEarth)
    let outer = 0
    for (const o of closeMoonPathsPx(spec, planet, this.moonOrbits)) {
      outer = Math.max(outer, o)
    }
    const zoom = familyZoom(base, outer / Z0, this.d.artW(), this.d.artH())
    return b.moonIndex === null ? zoom : this.moonFamilyZoom(b, zoom)
  }

  /* A moon framed at its planet's family zoom can be a dot (a giant's moons are tiny beside it), so its own radius sets a floor; the planet is drawn in the sky beside it. */
  private moonFamilyZoom(b: CloseBody, zoom: number): number {
    const target = this.targetOf(b)
    return target === null ? zoom : Math.min(this.frameOf(b), Math.max(zoom, (FAMILY_RADIUS_MIN_PX * Z0) / target.basePx))
  }
}
