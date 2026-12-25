import type { Camera, Point2 } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import { buildCloseScene, CloseRigs, type CloseScene } from '../render/closeScene'
import { buildSelfScene } from '../render/closeSelfBuild'
import { buildCometScene } from '../render/cometScene'
import { impactFaceOf } from '../render/impactFlash'
import { warmSelf } from '../render/closeSelfDraw'
import { SelfRigs } from '../render/closeSelfRigs'
import type { CloseInput } from '../render/closeTypes'
import type { WorldPaintSource } from '../render/worldGlobe'
import type { BodyView } from '../render/view'
import { Kind } from '../sim/bodies'
import { hostCut, hostForming, hostMask, starSystemSeed } from '../systems'
import { indexOfId } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { SelfClose } from './closeSelf'
import { SystemWorlds } from './systemWorlds'
import type { WorldLookup } from './worldLookup'

export interface CloseScenesDeps {
  seed: number
  client: Pick<SimClient, 'latest'>
  camera: Camera
  lookup: WorldLookup
  self: SelfClose
  clouds: () => boolean
  /* A home world's view on a planet of a host star, by its slot (LB-124 W4). */
  world?: (starId: number, slot: number) => WorldPaintSource | undefined
}

/* Builds the scene drawn past Z0 around the subject: a planet or moon with its system around it, or a body itself with the worlds of its system around it. Owns the globe and self rigs. */
export class CloseScenes {
  private readonly rigs = new CloseRigs()
  private readonly selfRigs = new SelfRigs()
  private readonly shift: Point2 = { x: 0, y: 0 }
  /* The system view's worlds, on the same rigs. */
  readonly worlds: SystemWorlds
  private readonly d: CloseScenesDeps

  constructor(deps: CloseScenesDeps) {
    this.d = deps
    this.worlds = new SystemWorlds(this.rigs, (starId, time) => {
      const frame = deps.client.latest
      const at = frame === null ? -1 : indexOfId(frame.id, frame.count, starId)
      return frame === null || at < 0 ? null : this.systemInput(frame, at, -1, -1, time, 0)
    }, (sysId) => starSystemSeed(deps.seed, sysId))
  }

  beginFrame(): void {
    this.rigs.beginFrame()
    this.worlds.beginFrame()
  }

  build(b: CloseBody | null, frame: FrameData, view: BodyView, systemTime: number, realTime: number, viewLon: number, spin = 0): CloseScene | null {
    if (b === null) {
      return null
    }
    const at = indexOfId(frame.id, frame.count, b.starId)
    if (at < 0) {
      return null
    }
    const { camera, lookup } = this.d
    const placed = lookup.focusWorld(b, view, systemTime, this.shift)
    const shiftX = placed ? (this.shift.x - camera.x) * camera.zoom : 0
    const shiftY = (placed ? (this.shift.y - camera.y) * camera.zoom : 0) - camera.lift
    if (b.comet !== undefined) {
      const item = lookup.comets(b.comet)
      return item === undefined ? null : buildCometScene({ input: this.systemInput(frame, at, -1, -1, systemTime, viewLon), item, rigs: this.rigs, shiftX, shiftY })
    }
    if (b.planetIndex === null) {
      const focus = this.d.self.focusAt(frame, at, b.sun)
      if (focus === null) {
        return null
      }
      const system = this.d.self.hosts(b.starId) ? this.systemInput(frame, at, -1, -1, systemTime, viewLon) : undefined
      return buildSelfScene({ focus, starId: b.starId, zoom: camera.zoom, viewW: camera.viewW, viewH: camera.viewH, freeH: camera.freeH, shiftX, shiftY, realTime, time: systemTime, rigs: this.selfRigs, globes: this.rigs, viewLon, system, now: view.pairs?.of(b.starId), stray: view.pairs?.strays?.get(b.starId) })
    }
    const scene = buildCloseScene(this.rigs, { ...this.systemInput(frame, at, b.planetIndex, b.moonIndex ?? -1, systemTime, viewLon + spin), shiftX, shiftY, now: view.pairs?.of(b.starId) })
    const struck = scene === null ? undefined : lookup.landed(b.planetIndex)
    if (scene !== null && struck !== undefined) {
      scene.impact = { ...impactFaceOf(struck.inX, struck.inY), phase: 1 - struck.glow, tier: struck.tier, planetIndex: b.planetIndex }
    }
    return scene
  }

  warm(b: CloseBody): void {
    const frame = this.d.client.latest
    const index = frame !== null && b.planetIndex === null ? indexOfId(frame.id, frame.count, b.starId) : -1
    const focus = frame !== null && index >= 0 ? this.d.self.focusAt(frame, index, b.sun) : null
    if (focus !== null) {
      warmSelf(this.selfRigs, focus)
    }
  }

  private systemInput(frame: FrameData, at: number, planetIndex: number, moonIndex: number, time: number, viewLon: number): CloseInput {
    const { camera, lookup, seed } = this.d
    const starId = frame.id[at]
    const aged = lookup.hostAged(frame, at)
    return {
      starId,
      spec: lookup.systemAround(starId),
      starSeed: starSystemSeed(seed, lookup.systemIdOfBody(starId)),
      planetIndex,
      moonIndex,
      mass: aged.pair === null ? aged.mass : aged.pair.lightMass,
      metals: frame.z[at],
      age: frame.age[at],
      zoom: camera.zoom,
      time,
      viewW: camera.viewW,
      viewH: camera.viewH,
      freeH: camera.freeH,
      viewLon,
      clouds: this.d.clouds(),
      pair: aged.pair,
      dead: frame.kind[at] !== Kind.Star,
      slots: { mask: hostMask(frame, at), cut: hostCut(frame, at), forming: hostForming(frame, at) },
      ...(this.d.world === undefined ? {} : { world: (slot: number) => this.d.world?.(starId, slot) }),
      ...(lookup.hasLife ? { life: (planetIndex: number): number => lookup.lifeRungOf(starId, planetIndex), civ: (planetIndex: number) => lookup.civOf(frame, at, planetIndex), colony: (slot: number) => lookup.colonyOf(frame, at, slot), moonBase: (slot: number, moon: number) => lookup.moonBaseOf(frame, at, slot, moon) } : {}),
    }
  }
}
