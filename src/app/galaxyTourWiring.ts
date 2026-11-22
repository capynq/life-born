import type { GalaxyTracker } from '../galaxies/tracker'
import type { Camera } from '../render/camera'
import { directorParam } from '../ui/params'
import { directorOf, loadSettings } from '../ui/settings'
import type { KeyValueStorage } from '../ui/onboarding'
import type { Hints } from '../ui/hints'
import { attachElementTip, type TipLayer } from '../ui/tooltip'
import type { GalaxyWatch } from './galaxies'
import type { CameraControl } from './cameraControl'
import { GalaxyFinder, type AnchorOf } from './galaxyFinder'
import { IdleTour, type TourTarget } from './idleTour'
import type { NextWorld } from './nextWorld'
import type { SelectionControl } from './selectionControl'

export interface GalaxyTourPorts {
  ui: HTMLElement
  tips: TipLayer
  storage: KeyValueStorage
  search: string
  reduced: boolean
  now: () => number
  camera: Camera
  galaxies: GalaxyTracker
  galaxyWatch: GalaxyWatch
  nextWorld: NextWorld
  selector: SelectionControl
  cam: CameraControl
  anchorOf: AnchorOf
  hudLine: HTMLElement
  hints: Hints
  openFinder: () => void
}

export interface GalaxyTour {
  finder: GalaxyFinder
  tour: IdleTour
}

export function wireGalaxyTour(p: GalaxyTourPorts): GalaxyTour {
  const { ui, tips, camera, galaxies, galaxyWatch, nextWorld, selector, cam, anchorOf } = p
  const finder = new GalaxyFinder(ui, { camera, galaxies, anchorOf, selector, cam })
  const tour = new IdleTour({
    ui,
    reduced: p.reduced,
    param: directorParam(p.search),
    setting: directorOf(loadSettings(p.storage)),
    now: p.now,
    galaxies,
    galaxyWatch,
    holdHint: (on) => {
      p.hints.hold(on)
    },
    tourWorld: () => nextWorld.tour(),
    flyGalaxy: (uid) => {
      finder.fly(uid)
    },
    select: (target: TourTarget) => {
      if (target.kind === 'galaxy') {
        selector.selectGalaxy(target.uid)
      } else {
        selector.selectPlanet(target.starId, target.planetIndex, target.name)
      }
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
    flying: () => cam.job !== null,
  })
  attachElementTip(tips, p.hudLine)
  p.hudLine.addEventListener('click', () => {
    p.openFinder()
  })
  return { finder, tour }
}
