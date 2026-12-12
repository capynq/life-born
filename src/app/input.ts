import type { Camera } from '../render/camera'
import type { GalaxyBorders } from '../render/galaxyBorders'
import { doubleClickStep, type CloseBody } from '../render/closeup'
import { SINGULARITY_REACH_ART } from '../render/bangFx'
import type { BangFx } from '../render/bangFx'
import type { PickHit, PickView } from '../render/pick'
import { selfKindOf } from '../render/selfKind'
import { hostSystemId } from '../systems'
import { actionForKey, allowedWhileHelp, type Action } from '../ui/actions'
import type { HelpOverlay } from '../ui/help'
import { attachInput, ignoresKeyAfterBang, startsUniverse } from '../ui/input'
import type { Onboarding } from '../ui/onboarding'
import type { ToastSink } from '../ui/toastPolicy'
import type { SimClient } from '../worker/client'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { FrameIntake } from './frameIntake'
import { wheelIntoFlight } from './flightWheel'
import type { Markers } from './markers'
import type { Opening } from './opening'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

const FOLLOW_CLICK_HINT = 'Esc stops following'

export interface InputDeps {
  canvas: HTMLCanvasElement
  camera: Camera
  client: Pick<SimClient, 'latest'>
  intake: Pick<FrameIntake, 'drawn'>
  cam: CameraControl
  closeUp: CloseUp
  selector: SelectionControl
  lookup: Pick<WorldLookup, 'hostSpecOf'>
  markers: Pick<Markers, 'pickDrawn'>
  borders: Pick<GalaxyBorders, 'galaxyAt'>
  opening: Pick<Opening, 'singularityDistance'>
  bangFx: Pick<BangFx, 'press'>
  onboarding: Pick<Onboarding, 'notify'>
  toasts: ToastSink
  help: Pick<HelpOverlay, 'isOpen'>
  actions: Record<Action, () => void>
  now: () => number
}

/* Pointer and keyboard. It turns what the player does into calls on the controllers, and keeps what only input knows: where the pointer is, when the bang happened (for the key lock after it) and whether the follow hint has been shown. */
export class Input {
  private where: { x: number; y: number } | null = null
  private bangAt: number | null = null
  private followHintShown = false
  private readonly d: InputDeps

  constructor(deps: InputDeps) {
    this.d = deps
    attachInput(deps.canvas, {
      onPan: (dx, dy) => {
        this.pan(dx, dy)
      },
      onZoom: (ax, ay, factor) => {
        this.zoomBy(ax, ay, factor)
      },
      onClick: (ax, ay, touch) => {
        this.click(ax, ay, touch)
      },
      onDoubleClick: (ax, ay, touch) => {
        this.doubleClick(ax, ay, touch)
      },
      onHover: (ax, ay) => {
        this.where = { x: ax, y: ay }
      },
      onHoverEnd: () => {
        this.where = null
      },
      onKey: (key) => {
        this.key(key)
      },
      panBlocked: () => deps.help.isOpen,
      turnKey: (key) => {
        if (deps.help.isOpen || !deps.closeUp.inLock() || (key !== 'ArrowLeft' && key !== 'ArrowRight')) {
          return false
        }
        deps.closeUp.turnKey(key === 'ArrowRight' ? 1 : -1)
        return true
      },
    })
  }

  get pointer(): { x: number; y: number } | null {
    return this.where
  }

  noteBang(at: number): void {
    this.bangAt = at
  }

  dispatch(action: Action): void {
    const { help, actions } = this.d
    if (help.isOpen && !allowedWhileHelp(action)) {
      return
    }
    actions[action]()
  }

  zoomBy(ax: number, ay: number, factor: number): void {
    const { cam, closeUp, onboarding } = this.d
    if (!wheelIntoFlight(this.d, factor)) {
      cam.userCancel()
      closeUp.zoomBy(ax, ay, factor, this.bodyAt(ax, ay))
    }
    onboarding.notify('zoomed', this.d.now())
  }

  /* The body drawn under a screen point that can grow past Z0: a planet, a moon, a star, a remnant, a hole or a rogue planet. */
  bodyAt(ax: number, ay: number): CloseBody | null {
    const { markers, intake } = this.d
    const hit = intake.drawn === null ? null : markers.pickDrawn(ax, ay, false)
    if (hit === null || intake.drawn === null) {
      return null
    }
    if (hit.kind === 'planet') {
      return { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null }
    }
    if (hit.kind === 'moon') {
      return { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hit.moonIndex }
    }
    if (hit.kind === 'comet') {
      return { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null, comet: hit.key }
    }
    const pick = intake.drawn.pick
    return selfKindOf(pick.kind[hit.index], pick.flags ? pick.flags[hit.index] : 0) === null ? null : { starId: pick.id[hit.index], planetIndex: null, moonIndex: null }
  }

  selectHit(frame: PickView, hit: PickHit): void {
    const { closeUp, selector, lookup } = this.d
    if (hit.kind === 'planet') {
      if (closeUp.travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null })) {
        return
      }
      const p = lookup.hostSpecOf(hostSystemId(frame, hit.starIndex), hit.starId).planets[hit.planetIndex]
      selector.selectPlanet(hit.starId, hit.planetIndex, p.name)
      return
    }
    if (hit.kind === 'moon') {
      if (closeUp.travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hit.moonIndex })) {
        return
      }
      selector.selectMoon(hit.starId, hit.planetIndex, hit.moonIndex)
      return
    }
    if (hit.kind === 'comet') {
      selector.selectComet(hit.starId, hit.planetIndex, hit.key)
      return
    }
    selector.selectStar(frame.id[hit.index])
  }

  private pan(dx: number, dy: number): void {
    const { closeUp, cam, camera, selector, onboarding } = this.d
    if (closeUp.inLock()) {
      closeUp.turnBy(dx)
      return
    }
    cam.cancelMotion()
    camera.panBy(dx, dy)
    selector.stopFollowing('pan')
    this.where = null
    onboarding.notify('panned', this.d.now())
  }

  private click(ax: number, ay: number, touch: boolean): void {
    const { bangFx, cam, client, opening, markers, intake, selector, toasts, onboarding, now } = this.d
    if (cam.job !== null) {
      cam.userCancel()
    }
    const frame = client.latest
    if (!frame || frame.epoch === 'singularity') {
      if (opening.singularityDistance(ax, ay) <= SINGULARITY_REACH_ART) {
        bangFx.press(now())
        return
      }
    }
    if (this.d.closeUp.city?.click(ax, ay) === true) {
      return
    }
    const hit = markers.pickDrawn(ax, ay, touch)
    if (frame && intake.drawn !== null && hit === null) {
      const galaxy = this.d.borders.galaxyAt(this.d.camera, ax, ay)
      if (galaxy !== null && galaxy !== selector.snapshot().galaxy) {
        selector.selectGalaxy(galaxy)
        onboarding.notify('selected', now())
        return
      }
    }
    if (!frame || intake.drawn === null || hit === null) {
      if (selector.snapshot().following) {
        if (!this.followHintShown) {
          this.followHintShown = true
          toasts.hint(FOLLOW_CLICK_HINT)
        }
        return
      }
      selector.clear('click-empty')
      return
    }
    this.selectHit(intake.drawn.pick, hit)
    onboarding.notify('selected', now())
  }

  private doubleClick(ax: number, ay: number, touch: boolean): void {
    const { cam, client, markers, intake, closeUp } = this.d
    if (cam.job !== null) {
      cam.userCancel()
    }
    const frame = client.latest
    const hit = markers.pickDrawn(ax, ay, touch)
    if (!frame || intake.drawn === null || hit === null) {
      cam.backOut()
      return
    }
    const target: Parameters<typeof doubleClickStep>[0] = hit.kind === 'body' ? (selfKindOf(intake.drawn.pick.kind[hit.index], intake.drawn.pick.flags ? intake.drawn.pick.flags[hit.index] : 0) !== null ? 'star' : 'body') : hit.kind === 'comet' ? 'planet' : hit.kind
    const step = doubleClickStep(target)
    if (step === 'ignore') {
      return
    }
    this.selectHit(intake.drawn.pick, hit)
    if (closeUp.traveling) {
      return
    }
    closeUp.diveIn()
  }

  private key(key: string): void {
    const { client, bangFx, help, now } = this.d
    const frame = client.latest
    if (ignoresKeyAfterBang(key, this.bangAt, now())) return
    if (startsUniverse(key, !frame || frame.epoch === 'singularity', help.isOpen)) {
      bangFx.press(now())
      return
    }
    const action = actionForKey(key)
    if (action !== null) {
      this.dispatch(action)
    }
  }
}
