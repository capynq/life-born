import type { Camera } from '../render/camera'
import type { GalaxyBorders } from '../render/galaxyBorders'
import { doubleClickStep, type CloseBody } from '../render/closeup'
import { SINGULARITY_REACH_ART } from '../render/bangFx'
import type { BangFx } from '../render/bangFx'
import type { PickHit, PickView } from '../render/pick'
import { selfKindOf } from '../render/selfKind'
import { actionForKey, allowedWhileHelp, type Action } from '../ui/actions'
import type { HelpOverlay } from '../ui/help'
import { attachInput, ignoresKeyAfterBang, startsUniverse } from '../ui/input'
import type { Onboarding } from '../ui/onboarding'
import type { SimClient } from '../worker/client'
import type { BangStage } from './bangStage'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { FrameIntake } from './frameIntake'
import { wheelIntoFlight } from './flightWheel'
import type { Markers } from './markers'
import type { Opening } from './opening'
import { starBody, type SelectionControl } from './selectionControl'

/* The actions that move the view or open a way to: none runs before the click on the Singularity. */
const VIEW_ACTIONS: ReadonlySet<Action> = new Set<Action>(['zoomIn', 'zoomOut', 'resetView', 'diveIn', 'diveOut', 'nextWorld', 'galaxies'])

function targetOf(frame: PickView, hit: PickHit): Parameters<typeof doubleClickStep>[0] {
  if (hit.kind === 'body') {
    return selfKindOf(frame.kind[hit.index], frame.flags ? frame.flags[hit.index] : 0) === null ? 'body' : 'star'
  }
  return hit.kind === 'comet' ? 'planet' : hit.kind
}

export interface InputDeps {
  canvas: HTMLCanvasElement
  camera: Camera
  client: Pick<SimClient, 'latest'>
  intake: Pick<FrameIntake, 'drawn'>
  cam: CameraControl
  closeUp: CloseUp
  selector: SelectionControl
  markers: Pick<Markers, 'pickDrawn'>
  borders: Pick<GalaxyBorders, 'galaxyAt'>
  opening: Pick<Opening, 'singularityDistance'> & { stage: Pick<BangStage, 'worldPaused'> }
  bangFx: Pick<BangFx, 'press' | 'called'>
  onboarding: Pick<Onboarding, 'notify'>
  help: Pick<HelpOverlay, 'isOpen'>
  actions: Record<Action, () => void>
  now: () => number
}

/* Pointer and keyboard. It turns what the player does into calls on the controllers, and keeps what only input knows: where the pointer is, when the bang happened (for the key lock after it) and what the first click of a double click hit. */
export class Input {
  private where: { x: number; y: number } | null = null
  private bangAt: number | null = null
  private clicked: ReturnType<typeof doubleClickStep> = 'back'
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
      onDoubleClick: () => {
        this.doubleClick()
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
      panBlocked: () => deps.help.isOpen || this.viewLocked,
      turnKey: (key) => {
        if (deps.help.isOpen || !deps.closeUp.turns || (key !== 'ArrowLeft' && key !== 'ArrowRight')) {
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

  /* Until the Big Bang is really called the view stays where it is: a click on a paused world waits for the clock, so it opens nothing yet. Every way to move the view asks here. */
  get viewLocked(): boolean {
    const { bangFx, client, opening } = this.d
    return (!client.latest || client.latest.epoch === 'singularity') && (!bangFx.called || opening.stage.worldPaused)
  }

  dispatch(action: Action): void {
    const { help, actions } = this.d
    if (help.isOpen && !allowedWhileHelp(action)) {
      return
    }
    if (this.viewLocked && VIEW_ACTIONS.has(action)) {
      return
    }
    actions[action]()
  }

  zoomBy(ax: number, ay: number, factor: number): void {
    const { cam, closeUp, onboarding } = this.d
    if (this.viewLocked) {
      return
    }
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
    return hit === null || intake.drawn === null ? null : this.bodyOfHit(intake.drawn.pick, hit)
  }

  private bodyOfHit(frame: PickView, hit: PickHit): CloseBody | null {
    if (hit.kind === 'planet') {
      return { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null }
    }
    if (hit.kind === 'moon') {
      return { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hit.moonIndex }
    }
    if (hit.kind === 'comet') {
      return { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null, comet: hit.key }
    }
    return selfKindOf(frame.kind[hit.index], frame.flags ? frame.flags[hit.index] : 0) === null ? null : starBody(frame.id[hit.index], hit.sun)
  }

  selectHit(frame: PickView, hit: PickHit): void {
    const { closeUp, selector } = this.d
    const body = this.bodyOfHit(frame, hit)
    if (body !== null) {
      closeUp.pick(body)
    } else if (hit.kind === 'body') {
      selector.selectStar(frame.id[hit.index])
      selector.setFollowing(true)
    }
  }

  private pan(dx: number, dy: number): void {
    const { closeUp, cam, camera, selector, onboarding } = this.d
    if (this.viewLocked) {
      return
    }
    if (closeUp.turns) {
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
    const { bangFx, cam, client, closeUp, opening, markers, intake, selector, onboarding, now } = this.d
    this.clicked = 'back'
    if (cam.job !== null) {
      cam.userCancel()
    }
    const frame = client.latest
    if (!frame || frame.epoch === 'singularity') {
      if (opening.singularityDistance(ax, ay) <= SINGULARITY_REACH_ART) {
        /* A double click on the Singularity is this one click: its second tap must not step the view out. */
        this.clicked = 'ignore'
        bangFx.press(now())
        return
      }
    }
    const inCity = closeUp.city?.active === true
    if (closeUp.city?.click(ax, ay) === true) {
      /* Inside a city a click does nothing, so a double click still steps out of it. */
      if (!inCity) {
        this.clicked = 'ignore'
      }
      return
    }
    const hit = markers.pickDrawn(ax, ay, touch)
    /* A missed click in a close-up keeps the body: only Esc, Backspace or a double click leave it. */
    if (hit === null && closeUp.closeShown()) {
      return
    }
    if (frame && intake.drawn !== null && hit === null) {
      const galaxy = this.d.borders.galaxyAt(this.d.camera, ax, ay)
      if (galaxy !== null && galaxy !== selector.snapshot().galaxy) {
        selector.selectGalaxy(galaxy)
        onboarding.notify('selected', now())
        return
      }
    }
    if (!frame || intake.drawn === null || hit === null) {
      selector.clear('click-empty')
      return
    }
    this.clicked = doubleClickStep(targetOf(intake.drawn.pick, hit))
    this.selectHit(intake.drawn.pick, hit)
    onboarding.notify('selected', now())
  }

  /* The first of the two clicks has selected what was there, which may since have moved toward the centre: the second works on that, not on what is under the pointer now. */
  private doubleClick(): void {
    const { cam, closeUp } = this.d
    if (this.viewLocked) {
      return
    }
    if (this.clicked === 'back') {
      closeUp.backOutStep()
      return
    }
    if (this.clicked === 'ignore' || closeUp.traveling) {
      return
    }
    if (cam.job !== null) {
      cam.userCancel()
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
