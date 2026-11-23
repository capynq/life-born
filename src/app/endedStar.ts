import type { Camera } from '../render/camera'
import type { GalaxyTracker } from '../galaxies/tracker'
import type { EndedBy } from '../names/bookTypes'
import type { NameBook } from '../names/book'
import type { FrameData } from '../worker/protocol'
import { indexOfId, type Selection, type SelectionStatus } from '../ui/selection'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { GalaxyWatch } from './galaxies'
import type { InputClock } from './inputClock'
import type { SelectionControl } from './selectionControl'

export const END_BEAT_MS = 1500

/* The camera moves the ended star's follow can end in: out to its galaxy, or out to the galaxy-zoom view of the spot, and the way out of a deep view. */
export interface EndedMoves {
  toGalaxy(uid: number): void
  toSpot(): void
  deep(): boolean
  stepOut(): void
  stop(): void
}

/* The galaxy a star was in the last time it was seen: the crumb keeps naming it once the star is gone. */
export interface EndedHost {
  uid: number
  name: string
}

export interface EndedStarDeps {
  selection: Pick<Selection, 'id' | 'following'>
  selector: Pick<SelectionControl, 'stopFollowing' | 'clear'>
  names: Pick<NameBook, 'endedByOf'>
  hostOf: (starId: number) => EndedHost | undefined
  galaxyExists: (uid: number) => boolean
  inputAt: () => number
  moves: EndedMoves
  follow: (id: number) => void
}

/* A selected body that has left the frame. Its card (the ending line) and the crumb stay until the player closes them or selects something else. If the camera was following it, then after a short beat that shows where it happened the camera glides out to its galaxy; a camera input in the beat cancels the glide. A body that ended another and still exists is offered as a Follow button, never followed on its own. */
export class EndedStar {
  private id: number | null = null
  private host: EndedHost | undefined
  private endedAt: number | null = null
  private armed = false
  private readonly d: EndedStarDeps

  constructor(deps: EndedStarDeps) {
    this.d = deps
  }

  get active(): boolean {
    return this.endedAt !== null
  }

  observe(status: SelectionStatus, at: number): void {
    const { selection, selector, hostOf, galaxyExists, inputAt, moves } = this.d
    if (selection.id !== this.id) {
      this.id = selection.id
      this.host = undefined
      this.endedAt = null
      this.armed = false
    }
    if (status === 'tracking' && this.id !== null) {
      this.endedAt = null
      this.armed = false
      this.host = hostOf(this.id) ?? this.host
      return
    }
    if (status !== 'absorbed' || this.id === null) {
      this.endedAt = null
      this.armed = false
      return
    }
    if (this.endedAt === null) {
      this.endedAt = at
      this.armed = selection.following
      return
    }
    if (!this.armed) {
      return
    }
    if (!selection.following) {
      this.armed = false
      return
    }
    if (inputAt() > this.endedAt) {
      this.armed = false
      selector.stopFollowing('star-ended-input')
      return
    }
    if (at - this.endedAt < END_BEAT_MS) {
      return
    }
    this.armed = false
    selector.stopFollowing('star-ended')
    if (this.host !== undefined && galaxyExists(this.host.uid)) {
      moves.toGalaxy(this.host.uid)
    } else {
      moves.toSpot()
    }
  }

  /* The galaxy the selected body was in, while it is gone. */
  hostOfEnded(id: number): EndedHost | undefined {
    return this.endedAt !== null && id === this.id ? this.host : undefined
  }

  /* The body that ended the selected one, when it is still in the frame. */
  offer(frame: FrameData): EndedBy | null {
    const id = this.d.selection.id
    const by = id === null ? undefined : this.d.names.endedByOf(id)
    return by !== undefined && indexOfId(frame.id, frame.count, by.id) >= 0 ? by : null
  }

  followOffered(): void {
    const id = this.d.selection.id
    const by = id === null ? undefined : this.d.names.endedByOf(id)
    if (by !== undefined) {
      this.d.follow(by.id)
    }
  }

  /* Esc on the ended card: it closes, and a deep view steps out. */
  dismiss(): void {
    const { moves, selector } = this.d
    const deep = moves.deep()
    moves.stop()
    selector.clear('key-dismiss-ended')
    this.endedAt = null
    this.armed = false
    if (deep) {
      moves.stepOut()
    }
  }
}

export interface EndedWorld {
  camera: Camera
  cam: CameraControl
  closeUp: CloseUp
  selection: Selection
  selector: SelectionControl
  names: Pick<NameBook, 'endedByOf'>
  galaxyWatch: GalaxyWatch
  galaxies: Pick<GalaxyTracker, 'find' | 'list'>
  input: Pick<InputClock, 'lastCameraAt'>
}

function typicalRadius(galaxies: Pick<GalaxyTracker, 'list'>): number {
  const radii = galaxies.list.filter((g) => g.established !== false).map((g) => g.radius).sort((a, b) => a - b)
  return radii.length === 0 ? 0 : radii[radii.length >> 1]
}

export function createEndedStar(w: EndedWorld): EndedStar {
  const { camera, cam, closeUp, selection, selector, galaxies } = w
  return new EndedStar({
    selection,
    selector,
    names: w.names,
    hostOf: (starId) => w.galaxyWatch.ofStar(starId) ?? undefined,
    galaxyExists: (uid) => galaxies.find(uid) !== undefined,
    inputAt: () => w.input.lastCameraAt,
    moves: {
      toGalaxy: (uid) => {
        cam.remember()
        cam.rideTo({ kind: 'galaxy', uid })
      },
      toSpot: () => {
        const radius = typicalRadius(galaxies)
        cam.remember()
        cam.startFlight({
          from: cam.attachedNow(),
          to: { kind: 'place', x: camera.x, y: camera.y, scale: cam.back.scale },
          zoom: radius > 0 ? Math.min(camera.zoom, cam.size.galaxyFitZoom(radius)) : camera.zoom,
          arrive: 'place',
          swap: null,
        })
      },
      deep: () => camera.inSystemRange() || closeUp.stop() !== 'system',
      stepOut: () => {
        cam.stepOut()
      },
      stop: () => {
        cam.cancelMotion()
      },
    },
    follow: (id) => {
      cam.cancelMotion()
      selector.selectStar(id)
      if (!selection.following) {
        selection.toggleFollow(false)
      }
    },
  })
}
