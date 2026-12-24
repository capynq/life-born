import type { GalaxyForms } from '../render/galaxyFormDraw'
import { shownMorph } from './galaxyKind'
import type { GalaxyTracker } from '../galaxies/tracker'
import type { Camera } from '../render/camera'
import { directorParam } from '../ui/params'
import { directorOf, loadSettings, tourWorldsOf } from '../ui/settings'
import type { KeyValueStorage } from '../ui/onboarding'
import type { Hints } from '../ui/hints'
import { attachElementTip, type TipLayer } from '../ui/tooltip'
import type { GalaxyWatch } from './galaxies'
import type { CameraControl } from './cameraControl'
import { GalaxyFinder, type AnchorOf } from './galaxyFinder'
import { IdleTour, type TourTarget } from './idleTour'
import { galaxyShot, TOUR_FALLBACK_ZOOM, typicalRadius } from './tourShot'
import { pickStarStop, starStopHolds, starStopZoom } from './tourStars'
import { RareBook } from './rare/rareBook'
import { RareFinder } from './rare/rareFinder'
import { RareFirsts } from './rare/rareFirsts'
import type { TourToastGate } from './tourToasts'
import type { OnceKeys } from '../ui/onceKeys'
import type { ToastSink } from '../ui/toastPolicy'
import { starsInView, TOUR_MIN_STARS_IN_VIEW } from './tourFraming'
import type { TourWorlds } from './tourWorlds'
import { lostAt } from './planetResume'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'

export interface GalaxyTourPorts {
  gate: TourToastGate
  seed: number
  onces: OnceKeys
  toasts: Pick<ToastSink, 'releaseHeld' | 'push'>
  ui: HTMLElement
  tips: TipLayer
  storage: KeyValueStorage
  search: string
  reduced: boolean
  now: () => number
  camera: Camera
  galaxies: GalaxyTracker
  galaxyWatch: GalaxyWatch
  tourWorlds: TourWorlds
  selector: SelectionControl
  cam: CameraControl
  anchorOf: AnchorOf
  client: Pick<SimClient, 'latest'>
  forms: Pick<GalaxyForms, 'formOf' | 'modelOf'>
  lookup: WorldLookup
  hudLine: HTMLElement
  hints: Hints
  openFinder: () => void
}

export interface GalaxyTour {
  finder: GalaxyFinder
  tour: IdleTour
}

/* A mouse take-over selects what the tour was showing; a world that was lost on the way falls back to its star. */
export function selectTourTarget(target: TourTarget, selector: Pick<SelectionControl, 'selectGalaxy' | 'selectStar' | 'selectPlanet'>, frame: FrameData | null, lookup: Pick<WorldLookup, 'slotAt'>): void {
  if (target.kind === 'galaxy') {
    selector.selectGalaxy(target.uid)
  } else if (target.kind === 'star') {
    selector.selectStar(target.starId)
  } else if (frame === null || lostAt(lookup, target.starId, target.planetIndex, frame)) {
    selector.selectStar(target.starId)
  } else {
    selector.selectPlanet(target.starId, target.planetIndex, target.name)
  }
}

export function wireGalaxyTour(p: GalaxyTourPorts): GalaxyTour {
  const { ui, tips, camera, galaxies, galaxyWatch, tourWorlds, selector, cam, anchorOf, client, lookup } = p
  const selectedUid = (): number | null => {
    const { star, galaxy } = selector.snapshot()
    return star === null ? galaxy : (galaxyWatch.ofStar(star)?.uid ?? null)
  }
  const shotView = () => ({ viewW: camera.viewW, viewH: camera.freeH, minZoom: camera.minZoom })
  const rare = new RareFinder({ seed: p.seed, tips, book: new RareBook(p.seed, () => galaxies.list), firsts: new RareFirsts(p.onces), toasts: p.toasts, camera, client, selector, cam, lookup })
  const finder = new GalaxyFinder(ui, { camera, galaxies, anchorOf, selector, cam, selectedUid, recordStars: (uid) => galaxyWatch.recordOf(uid)?.stars, forms: p.forms, rare })
  const tour = new IdleTour({
    ui,
    reduced: p.reduced,
    param: directorParam(p.search),
    setting: directorOf(loadSettings(p.storage)),
    now: p.now,
    galaxies,
    galaxyWatch,
    morphOf: (g) => shownMorph(p.forms, g),
    holdHint: (on) => {
      p.hints.hold(on)
      p.gate.active = on
      if (!on) {
        p.toasts.releaseHeld?.()
      }
    },
    worlds: tourWorldsOf(loadSettings(p.storage)),
    tourWorld: () => tourWorlds.next(),
    hasWorld: () => tourWorlds.has(),
    flyWorld: (target) => {
      if (target.kind === 'world') {
        cam.rideTo({ kind: 'body', body: { starId: target.starId, planetIndex: target.planetIndex, moonIndex: null } }, camera.systemViewZoom(), true)
      }
    },
    worldAlive: (starId, planetIndex) => tourWorlds.alive(starId, planetIndex),
    flyGalaxy: (uid) => {
      const shot = galaxyShot(client.latest, galaxies.list, uid, anchorOf, shotView())
      cam.rideTo({ kind: 'galaxy', uid }, shot?.zoom, true, shot === undefined ? TOUR_FALLBACK_ZOOM : undefined)
    },
    thin: (uid) => galaxyShot(client.latest, galaxies.list, uid, anchorOf, shotView())?.thin === true,
    tourStar: (seen, turn) => {
      const frame = client.latest
      return frame === null || frame.epoch !== 'cosmos' ? null : pickStarStop(frame, galaxies.list.filter((g) => g.established !== false), seen, turn)
    },
    flyStar: (star) => {
      const frame = client.latest
      const home = galaxies.find(star.uid)
      const typical = frame === null || home === undefined ? 0 : typicalRadius(frame, home.members)
      cam.rideTo({ kind: 'star', id: star.starId }, starStopZoom(star.radius, typical, camera.maxZoom), true)
    },
    starAlive: (starId, stop) => {
      const frame = client.latest
      return frame === null || starStopHolds(frame, starId, stop)
    },
    select: (target) => {
      selectTourTarget(target, selector, client.latest, lookup)
    },
    clearSelection: () => {
      const snap = selector.snapshot()
      if (snap.star !== null || snap.galaxy !== null) {
        selector.clear('idle-tour')
      }
    },
    cancelMotion: () => {
      cam.cancelMotion()
    },
    letGo: () => {
      cam.endRide()
    },
    flying: () => cam.job !== null,
    framed: (uid) => {
      const galaxy = galaxies.find(uid)
      const frame = client.latest
      return galaxy !== undefined && (frame === null || starsInView(frame, galaxy.members, camera) >= TOUR_MIN_STARS_IN_VIEW)
    },
  })
  attachElementTip(tips, p.hudLine)
  p.hudLine.addEventListener('click', () => {
    p.openFinder()
  })
  return { finder, tour }
}
