import type { FinaleReadout } from '../app/finaleController'
import { ART_SCALE } from '../config'
import { Kind } from '../sim/bodies'
import { nearImage } from '../render/period'
import { ageHost, hostTimeOf, isHabitable, summarizeSystem } from '../systems/habitability'
import { planetAnchorInto, zoomToRevealMoons, type Point } from '../render/planets'
import type { ProbeStats } from '../render/followProbe'
import type { BorderStat } from '../render/galaxyBorders'
import type { CloseScene } from '../render/closeScene'
import type { PickView } from '../render/pick'
import { OUTLINE_REACH } from '../galaxies/membership'
import { isStellar, massWeight } from '../galaxies/cluster'
import { morphLabel } from '../galaxies/morphology'
import type { Galaxy } from '../galaxies/tracker'
import type { HaloRow } from '../galaxies/haloRows'
import { galaxyRowsOf, type GalaxyRow as GalaxyRecordRow } from '../features/galaxyRecords/frame'
import { lifeRowsOf, type LifeRow } from '../features/life/frame'
import { effectiveSpec, hostCut, hostForming, hostHit, hostMask, hostSystemId, hostTraits, readSlot, type PlanetState } from '../systems'
import { systemOfStar } from '../systems/seed'
import { rotationNow } from '../systems/spin'
import { pairAt } from '../systems/pairDisplay'
import type { PlanetSpec, SystemSpec } from '../systems/types'
import { galaxyRow, fieldShare, frameReadout, hudLinesOf, type CameraReadout, type FrameReadout, type GalaxyRow, type HoleFacts } from '../ui/devReadouts'
import { indexOfId } from '../ui/selection'
import { impactNote } from '../ui/impactNotes'
import { requireElement } from '../ui/dom'
import type { FrameData } from '../worker/protocol'
import type { DevPorts } from '../app/ports'
import { paceHooksOf, type PaceHooks, type PaceSource } from './paceHooks'

const PROBE_SETTLE_MS = 500

function rotationFields(frame: FrameData, i: number): { periodS: number; pulsar: boolean; lambda: number; jet: boolean } {
  const { periodS, pulsar } = rotationNow(frame.kind[i], frame.mass[i], frame.age[i], frame.life[i], frame.rot[i], frame.rotAge[i])
  return { periodS, pulsar, lambda: Math.abs(frame.feed[i]), jet: frame.holeJet[i] === 1 }
}

export interface DevExtras {
  seed: number
  pace: PaceSource
  finale(): FinaleReadout
  gravity(): { threads: number; pooled: number }
  borderStats(): readonly BorderStat[]
  borderAnchor(uid: number): { x: number; y: number } | undefined
  galaxyList(): readonly Galaxy[]
  galaxy(uid: number): Galaxy | undefined
  selectedGalaxyUid(): number | null
  labelledGalaxyUids(): Set<number>
  haloRow(uid: number): HaloRow | undefined
  blackHoleMass(id: number): number | undefined
  drawTimes(): number[]
  drawn(): { pick: PickView; systemTime: number } | null
  planetAnchor: Point
  systemAround(starId: number): SystemSpec
  hostAt(frame: FrameData, index: number): SystemSpec
  worldState(planet: PlanetSpec, frame: FrameData, index: number): PlanetState
  clearLog(): ReturnType<DevHooks['clearLog']>
  shownClose(): CloseScene | null
  pickAt(ax: number, ay: number): PickedBody | null
}

export interface PickedBody {
  kind: string
  starId: number
  planet: number | null
  moon: number | null
}

const STRUCK_RECENT_S = 40

export type DevHooks = PaceHooks & {
  finale(): FinaleReadout
  selectPlanet(moon?: boolean, want?: string): string | null
  selectGalaxy(uid?: number): string | null
  followProbe(frames: number, mode: 'star' | 'planet' | 'galaxy'): Promise<ProbeStats>
  setSpeed(target: number): number
  borderStats(): BorderStat[]
  galaxyAnchor(): { x: number; y: number } | null
  galaxyCentroid(): { x: number; y: number } | null
  planetScreenPos(hostId: number, index: number): { x: number; y: number } | null
  clearLog(): { reason: string; at: number; star: number | null; planet: string | null; following: boolean; galaxy: number | null }[]
  closeActors(): { x: number; y: number; r: number; planet: number; moon: number | null; layer: number; kind: 'planet' | 'moon'; id: number; tier: string | null }[]
  pickAt(x: number, y: number): PickedBody | null
  selfClose(): { kind: string; r: number; cx: number; cy: number; phase: number; jet: number; wind: number; holeBuilds: number; starBuilds: number } | null
  selectionState(): { star: number | null; following: boolean; planet: number | null; moon: number | null; name: string | null; zoom: number }
  selectBody(id: number, follow: boolean): boolean
  bodies(): Array<{ id: number; kind: number; flags: number; sysId: number; sysMask: number; sysCut: number; sysForming: number; z: number; sysBarren: number; sysTraits: number; sysHit: number; sysBornAt: number; age: number; rogueIdx: number; x: number; y: number; periodS: number; pulsar: boolean; lambda: number; jet: boolean }>
  habitableReadings(): { id: number; mass: number; age: number; pair: boolean; staticHabitable: number; agedHabitable: number; staticWorlds: number[]; agedWorlds: number[] }[]
  diveIn(): void
  cameraPose(id: number): { x: number; y: number; zoom: number; bodyX: number; bodyY: number; artScale: number; following: boolean; followsBody: boolean }
  gravityThreads(): number
  gravityPooled(): number
  cameraState(): {
    flight: string | null
    flightMs: number | null
    flightFrom: string | null
    zoom: number
    maxZoom: number
    lock: boolean
    held: boolean
    followKey: string | null
    followsBody: boolean
    targetScreen: [number, number] | null
  } & CameraReadout
  camera(): CameraReadout
  pairs(): { id: number; stage: number; mA: number; mB: number; sep: number; regime: string }[]
  simTime(): number
  drawSamples(): number[]
  galaxies(): GalaxyRow[]
  frame(): FrameReadout | null
  frameInfo(): { steps: number; time: number; epochTime: number; count: number } | null
  galaxyRecords(): GalaxyRecordRow[]
  life(): LifeRow[]
  fieldShare(): number | null
  hud(): string[]
}

export function installDevHooks(ports: DevPorts, extras: DevExtras): void {
  const debugWindow = window as Window & { __lifeborn?: DevHooks }
  debugWindow.__lifeborn = {
    ...paceHooksOf(extras.pace),
    gravityThreads: () => extras.gravity().threads,
    gravityPooled: () => extras.gravity().pooled,
    borderStats: () => extras.borderStats().map((s) => ({ ...s })),
    galaxyCentroid: (): { x: number; y: number } | null => {
      const body = ports.frame.rendered()
      const uid = extras.selectedGalaxyUid()
      const galaxy = uid === null ? undefined : extras.galaxy(uid)
      if (galaxy === undefined || body.id === undefined || body.mass === undefined) {
        return null
      }
      const reach = OUTLINE_REACH * galaxy.radius
      const frame = ports.frame.latest()
      const period = frame ? frame.period : 0
      const anchor = extras.borderAnchor(galaxy.uid)
      if (anchor === undefined) {
        return null
      }
      let sx = 0
      let sy = 0
      let w = 0
      for (let i = 0; i < body.count; i++) {
        if (!isStellar(body.kind[i]) || !galaxy.members.has(body.id[i])) {
          continue
        }
        const x = nearImage(body.x[i], anchor.x, period)
        const y = nearImage(body.y[i], anchor.y, period)
        if (Math.hypot(x - anchor.x, y - anchor.y) > reach) {
          continue
        }
        const wi = massWeight(body.mass[i])
        sx += wi * x
        sy += wi * y
        w += wi
      }
      return w > 0 ? { x: sx / w, y: sy / w } : null
    },
    galaxyAnchor: (): { x: number; y: number } | null => {
      const uid = extras.selectedGalaxyUid()
      if (uid === null) {
        return null
      }
      const anchor = extras.borderAnchor(uid)
      return anchor === undefined ? null : { x: anchor.x, y: anchor.y }
    },
    bodies: () => {
      const frame = ports.frame.latest()
      if (!frame) {
        return []
      }
      const out: ReturnType<DevHooks['bodies']> = []
      for (let i = 0; i < frame.count; i++) {
        out.push({
          id: frame.id[i],
          kind: frame.kind[i],
          flags: frame.flags[i],
          sysId: frame.sysId[i],
          sysMask: frame.sysMask[i],
          sysCut: frame.sysCut[i],
          sysForming: frame.sysForming[i],
          z: frame.z[i],
          sysBarren: frame.sysBarren[i],
          sysTraits: frame.sysTraits[i],
          sysHit: frame.sysHit[i],
          sysBornAt: frame.sysBornAt[i],
          age: frame.age[i],
          rogueIdx: frame.rogueIdx[i],
          x: frame.x[i],
          y: frame.y[i],
          ...rotationFields(frame, i),
        })
      }
      return out
    },
    diveIn: (): void => {
      ports.camera.dive()
    },
    cameraState: () => {
      const motion = ports.camera.motion()
      return {
        flight: motion.flight,
        flightMs: motion.flightMs,
        flightFrom: motion.flightFrom,
        maxZoom: ports.camera.maxZoom(),
        lock: motion.lock,
        held: motion.held,
        followKey: ports.selection.followKey(),
        followsBody: ports.selection.followsBody(),
        targetScreen: motion.targetScreen,
        ...ports.camera.readout(),
      }
    },
    camera: () => ports.camera.readout(),
    pairs: () => {
      const frame = ports.frame.latest()
      const out: { id: number; stage: number; mA: number; mB: number; sep: number; regime: string }[] = []
      for (let i = 0; frame && i < frame.count; i++) {
        if (frame.pairStage[i] > 0) {
          out.push({
            id: frame.id[i],
            stage: frame.pairStage[i],
            mA: frame.pairMassA[i],
            mB: frame.pairMassB[i],
            sep: frame.pairSep[i],
            regime: pairAt(extras.seed, frame, i, frame.id[i])?.regime ?? '',
          })
        }
      }
      return out
    },
    habitableReadings: () => {
      const frame = ports.frame.latest()
      const out: ReturnType<DevHooks['habitableReadings']> = []
      if (!frame) {
        return out
      }
      for (let i = 0; i < frame.count; i++) {
        if (frame.kind[i] !== Kind.Star) {
          continue
        }
        const id = frame.id[i]
        const sysId = hostSystemId(frame, i)
        const mask = hostMask(frame, i)
        const cut = hostCut(frame, i)
        const forming = hostForming(frame, i)
        const mass = frame.mass[i]
        const pair = pairAt(extras.seed, frame, i, id)
        const spec = effectiveSpec(systemOfStar(extras.seed, sysId), hostTraits(frame, i))
        const still = summarizeSystem(spec, mass, mask, cut, pair, forming)
        const aged = ageHost(mass, pair, hostTimeOf(frame, i))
        const now = summarizeSystem(spec, aged.mass, mask, cut, aged.pair, forming)
        out.push({ id, mass, age: frame.age?.[i] ?? 0, pair: pair !== null, staticHabitable: still.habitable, agedHabitable: now.habitable, staticWorlds: still.worlds ? [...still.worlds] : [], agedWorlds: now.worlds ? [...now.worlds] : [] })
      }
      return out
    },
    simTime: () => ports.frame.simTime(),
    finale: () => extras.finale(),
    drawSamples: () => extras.drawTimes(),
    galaxies: (): GalaxyRow[] => {
      const frame = ports.frame.latest()
      const period = frame ? frame.period : 0
      const outlined = extras.borderStats()
      const labelled = extras.labelledGalaxyUids()
      const pose = ports.camera.pose()
      const holeOf = (uid: number): HoleFacts | undefined => {
        const row = extras.haloRow(uid)
        if (row === undefined || row.centralHoleId < 0) {
          return undefined
        }
        const mass = extras.blackHoleMass(row.centralHoleId)
        return mass === undefined ? undefined : { mass, stellarMass: row.stellarMass }
      }
      return extras.galaxyList().map((g) => {
        const anchor = extras.borderAnchor(g.uid)
        const wx = anchor?.x ?? nearImage(g.cx, pose.x, period)
        const wy = anchor?.y ?? nearImage(g.cy, pose.y, period)
        const screen = ports.camera.worldToScreen(wx, wy)
        return galaxyRow({
          uid: g.uid,
          key: g.key,
          name: g.name,
          count: g.count,
          type: morphLabel(g.morph, g.size),
          hole: holeOf(g.uid),
          worldX: wx,
          worldY: wy,
          screenX: screen.x * ART_SCALE,
          screenY: screen.y * ART_SCALE,
          radiusPx: g.radius * pose.zoom * ART_SCALE,
          outlined: outlined.some((s) => s.uid === g.uid && s.pixelsDrawn > 0),
          labelShown: labelled.has(g.uid),
        })
      })
    },
    frame: (): FrameReadout | null => {
      const frame = ports.frame.latest()
      return frame ? frameReadout(frame) : null
    },
    frameInfo: () => {
      const frame = ports.frame.latest()
      return frame ? { steps: frame.steps, time: frame.time, epochTime: frame.epochTime, count: frame.count } : null
    },
    galaxyRecords: (): GalaxyRecordRow[] => galaxyRowsOf(ports.frame.latest()?.galaxies),
    life: (): LifeRow[] => lifeRowsOf(ports.frame.latest()?.lifeRows),
    fieldShare: (): number | null => {
      const frame = ports.frame.latest()
      return frame ? fieldShare(frame.kind, frame.id, frame.count, extras.galaxyList().map((g) => g.members)) : null
    },
    hud: (): string[] => hudLinesOf([...requireElement('ui').querySelectorAll<HTMLElement>('.hud .line')]),
    cameraPose: (id: number) => {
      const frame = ports.frame.latest()
      const at = frame ? indexOfId(frame.id, frame.count, id) : -1
      const pose = ports.camera.pose()
      return {
        x: pose.x,
        y: pose.y,
        zoom: pose.zoom,
        bodyX: at >= 0 && frame ? nearImage(frame.x[at], pose.x, frame.period) : NaN,
        bodyY: at >= 0 && frame ? nearImage(frame.y[at], pose.y, frame.period) : NaN,
        artScale: ART_SCALE,
        following: ports.selection.following(),
        followsBody: ports.selection.followsBody(),
      }
    },
    selectBody: (id: number, follow: boolean): boolean => {
      const frame = ports.frame.latest()
      if (!frame || indexOfId(frame.id, frame.count, id) < 0) {
        return false
      }
      ports.selection.selectStar(id)
      if (follow) {
        ports.selection.toggleFollow()
      }
      return true
    },
    setSpeed: (target: number): number => {
      for (let k = 0; k < 12 && ports.speed.speed() !== target; k++) {
        ports.speed.step(ports.speed.speed() < target ? 'faster' : 'slower')
      }
      return ports.speed.speed()
    },
    planetScreenPos: (hostId: number, index: number) => {
      const drawn = extras.drawn()
      if (drawn === null) {
        return null
      }
      const starIndex = indexOfId(drawn.pick.id, drawn.pick.count, hostId)
      const planet = extras.systemAround(hostId).planets[index]
      if (starIndex < 0 || !planet) {
        return null
      }
      const screen = ports.camera.worldToScreen(drawn.pick.x[starIndex], drawn.pick.y[starIndex])
      const anchor = extras.planetAnchor
      planetAnchorInto(anchor, screen.x, screen.y, ports.camera.pose().zoom, planet, drawn.systemTime)
      return { x: anchor.x * ART_SCALE, y: anchor.y * ART_SCALE }
    },
    clearLog: () => extras.clearLog().map((r) => ({ ...r })),
    closeActors: () => {
      const close = extras.shownClose()
      return close === null
        ? []
        : close.actors.map((a) => ({ x: a.sx * ART_SCALE, y: a.sy * ART_SCALE, r: a.r * ART_SCALE, planet: a.planetIndex, moon: a.moonIndex, layer: a.layer, kind: a.moonIndex === null ? ('planet' as const) : ('moon' as const), id: close.starId, tier: a.tier ?? null }))
    },
    pickAt: (x: number, y: number) => extras.pickAt(x / ART_SCALE, y / ART_SCALE),
    selfClose: () => {
      const self = extras.shownClose()?.self
      return self === undefined ? null : { kind: self.focus.kind, r: self.r, cx: self.cx, cy: self.cy, phase: self.rigs.phase, jet: self.rigs.jet, wind: self.rigs.wind, holeBuilds: self.rigs.hole.stats.builds, starBuilds: self.rigs.star.builds }
    },
    selectionState: () => ({
      star: ports.selection.starId(),
      following: ports.selection.following(),
      planet: ports.selection.planet()?.index ?? null,
      moon: ports.selection.planet()?.moon ?? null,
      name: ports.selection.planet()?.name ?? null,
      zoom: ports.camera.pose().zoom,
    }),
    followProbe: (frames: number, mode: 'star' | 'planet' | 'galaxy'): Promise<ProbeStats> =>
      new Promise<ProbeStats>((resolve) => {
        if (mode === 'star') {
          ports.selection.dropPlanet()
        }
        if (mode === 'galaxy') {
          ports.selection.followLargestGalaxy()
        }
        if (ports.selection.starId() !== null && !ports.selection.following()) {
          ports.selection.toggleFollow()
        }
        ports.probe.arm(frames, mode, ports.clock.now() + PROBE_SETTLE_MS, resolve)
      }),
    selectPlanet: (moon = false, want?: string): string | null => {
      const frame = ports.frame.latest()
      if (!frame || frame.epoch !== 'cosmos') {
        return null
      }
      const view = ports.camera.viewSize()
      const cx = view.width / 2
      const cy = view.height / 2
      const eye = ports.camera.pose()
      const stars: { index: number; dist: number }[] = []
      for (let i = 0; i < frame.count; i++) {
        if (frame.kind[i] !== Kind.Star) {
          continue
        }
        const screen = ports.camera.worldToScreen(nearImage(frame.x[i], eye.x, frame.period), nearImage(frame.y[i], eye.y, frame.period))
        const sx = screen.x - cx
        const sy = screen.y - cy
        stars.push({ index: i, dist: Math.hypot(sx, sy) })
      }
      stars.sort((a, b) => a.dist - b.dist)
      const candidates = stars.filter((c) => systemOfStar(extras.seed, hostSystemId(frame, c.index)).planets.length > 0)
      if (candidates.length === 0) {
        return null
      }
      const pick = (): { index: number; planet: number } | null => {
        for (const c of want === undefined ? candidates.slice(0, 20) : candidates) {
          const host = effectiveSpec(systemOfStar(extras.seed, hostSystemId(frame, c.index)), hostTraits(frame, c.index))
          const k = moon
            ? host.planets.findIndex((p) => p.moons.length > 0)
            : host.planets.findIndex((p, planetIndex) => {
                if (readSlot(frame, c.index, host, planetIndex).state !== 'present') {
                  return false
                }
                if (want === 'impacted' || want === 'oceans') {
                  const was = systemOfStar(extras.seed, hostSystemId(frame, c.index)).planets[planetIndex]
                  const note = impactNote(was, p, extras.worldState(was, frame, c.index).cls, extras.worldState(p, frame, c.index).cls)
                  return note !== undefined && (want === 'impacted' || note.startsWith('oceans'))
                }
                if (want === 'struck') {
                  const last = hostHit(frame, c.index)
                  return last > 0 && (last & 7) === planetIndex && frame.time - Math.floor(last / 16) < STRUCK_RECENT_S
                }
                const st = extras.worldState(p, frame, c.index)
                return want === undefined ? isHabitable(st) : want === 'locked' ? isHabitable(st) && st.lock === 'locked' : st.cls === want
              })
          if (k >= 0) {
            return { index: c.index, planet: k }
          }
        }
        return null
      }
      const chosen = pick() ?? { index: candidates[0].index, planet: 0 }
      const starId = frame.id[chosen.index]
      const planet = extras.hostAt(frame, chosen.index).planets[chosen.planet]
      if (planet === undefined || (moon && planet.moons.length === 0)) {
        return null
      }
      ports.camera.cancelMotion()
      ports.camera.rememberReturn()
      const pose = ports.camera.pose()
      const frameSpec = systemOfStar(extras.seed, hostSystemId(frame, chosen.index))
      let zoom = ports.camera.systemZoom(frameSpec)
      if (moon) {
        zoom = Math.min(ports.camera.maxZoom(), Math.max(zoom, zoomToRevealMoons(frameSpec, chosen.planet)))
      }
      ports.camera.setPose(nearImage(frame.x[chosen.index], pose.x, frame.period), nearImage(frame.y[chosen.index], pose.y, frame.period), zoom)
      if (moon) {
        ports.selection.selectMoon(starId, chosen.planet, 0)
      } else {
        ports.selection.selectPlanet(starId, chosen.planet, planet.name)
      }
      if (!ports.selection.following()) {
        ports.selection.toggleFollow()
      }
      return moon ? planet.moons[0].name : planet.name
    },
    selectGalaxy: (uid?: number): string | null => {
      let largest: Galaxy | undefined
      for (const g of extras.galaxyList()) {
        if (uid !== undefined ? g.uid === uid : largest === undefined || g.count > largest.count) {
          largest = g
        }
      }
      if (largest === undefined) {
        return null
      }
      ports.camera.cancelMotion()
      ports.camera.rememberReturn()
      const period = ports.frame.latest()?.period ?? 0
      const pose = ports.camera.pose()
      ports.camera.setPose(nearImage(largest.cx, pose.x, period), nearImage(largest.cy, pose.y, period), ports.camera.galaxyZoom(largest.radius))
      ports.selection.selectGalaxy(largest.uid)
      return largest.name
    },
  }
}
