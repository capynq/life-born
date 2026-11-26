import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from '../render/camera'
import type { ToastSink } from '../ui/toastPolicy'
import { END_MESSAGE, END_PIN } from '../ui/fate'
import type { PinKey } from '../ui/feedTypes'
import { say } from '../ui/messages'
import type { SpeedControl } from '../ui/speed'
import type { SimClient } from '../worker/client'
import type { CameraControl } from './cameraControl'
import type { FrameIntake } from './frameIntake'
import type { OpeningPort } from './ports'
import { RipFrame } from './ripFrame'

export interface OpeningPortDeps {
  speed: SpeedControl
  syncSpeed: () => void
  toasts: Pick<ToastSink, 'push' | 'log'>
  client: Pick<SimClient, 'requestSave'>
  camera: Camera
  cam: CameraControl
  intake: Pick<FrameIntake, 'drawn'>
  galaxies: { readonly list: readonly Galaxy[] }
  selection: { readonly following: boolean }
  galaxyWatch: { readonly sel: { readonly following: boolean } | null; firstUid?(): number | null }
  nextWorld?: { visitFirst(): void }
  input: { readonly lastSeconds: number }
  feed: { log: { hasPinned(pin: PinKey): boolean } }
}

function biggestUid(list: readonly Galaxy[]): number | null {
  let best: number | null = null
  let bestCount = 0
  for (const galaxy of list) {
    if (galaxy.established !== false && galaxy.count > bestCount) {
      bestCount = galaxy.count
      best = galaxy.uid
    }
  }
  return best
}

/* Built from a thunk because the page controllers it reads are declared after the Opening that receives it. */
export function openingPortOf(deps: () => OpeningPortDeps): OpeningPort {
  return {
    speed: () => deps().speed.speed,
    rate: () => deps().speed.effective,
    setRate: (rate) => {
      const d = deps()
      d.speed.setRate(rate)
      d.syncSpeed()
    },
    halt: () => {
      const d = deps()
      d.speed.halt()
      d.syncSpeed()
    },
    toast: (messages) => {
      deps().toasts.push(messages)
    },
    log: (messages) => {
      deps().toasts.log(messages)
    },
    logEnd: (end) => {
      const d = deps()
      if (!d.feed.log.hasPinned(END_PIN[end])) {
        d.toasts.log([say(END_MESSAGE[end])])
      }
    },
    requestSave: () => {
      deps().client.requestSave()
    },
    galaxyCount: () => deps().galaxies.list.filter((g) => g.established !== false).length,
    firstGalaxy: () => deps().galaxyWatch.firstUid?.() ?? null,
    visitWorld: () => {
      deps().nextWorld?.visitFirst()
    },
    singularityAt: () => {
      const { camera } = deps()
      return { x: camera.worldToScreenX(0), y: camera.worldToScreenY(0) }
    },
    zoom: () => deps().camera.zoom,
    maxZoom: () => deps().camera.maxZoom,
    lastTouchAt: () => deps().cam.lastTouchAt,
    flyPlace: (x, y, reason, time, zoom, starId) => {
      deps().cam.flyPlace(x, y, reason, time, zoom, starId === undefined ? undefined : { kind: 'star', id: starId })
    },
    biggestGalaxy: () => biggestUid(deps().galaxies.list),
    ripFrame: (uid) => {
      const { galaxies, intake, camera } = deps()
      const members = galaxies.list.find((g) => g.uid === uid)?.members
      return members === undefined ? null : new RipFrame(members, { drawn: () => intake.drawn?.pick ?? null, period: () => camera.period, viewMin: () => Math.min(camera.viewW, camera.viewH) })
    },
    rideTo: (uid) => {
      deps().cam.rideTo({ kind: 'galaxy', uid })
    },
    lastInputAt: () => deps().input.lastSeconds,
    cancelMotion: () => {
      deps().cam.cancelMotion()
    },
    framingAuto: () => deps().cam.framingAuto,
    setGuide: (guide) => {
      deps().cam.setFramingGuide(guide)
    },
    following: () => {
      const { selection, galaxyWatch } = deps()
      return selection.following || (galaxyWatch.sel !== null && galaxyWatch.sel.following)
    },
  }
}
