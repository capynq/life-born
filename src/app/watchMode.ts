import { CIV_FLAG } from '../features/civs/frame'
import type { Camera } from '../render/camera'
import type { FocusTarget } from '../ui/feedTypes'
import { indexOfId } from '../ui/selection'
import type { SpeedControl } from '../ui/speed'
import type { FrameData } from '../worker/protocol'
import type { CameraControl } from './cameraControl'
import type { CivBook, CivInfo } from './civBook'
import { civPlaceOf } from './civCard'
import { OwnSelection } from './people/ownSelection'
import type { SelectionControl } from './selectionControl'
import { rateOfStop, STOP, TheirPace } from './theirPace'
import { frameKindOf, starsFrameOf, type FrameKind } from './watchFraming'

/* Watch mode (LB-124, LB-147): one civilisation followed by the view and, at "their pace", by the clock. It owns which civ, whether the clock is at their pace or the player's own pick, the pick to give back, and how the camera frames them; what the card says of them is the people's desk (peopleDesk.ts). Selection and flights go through SelectionControl and CameraControl (one writer each, LB-16); the clock through SpeedControl and the page's one pace sender.
   - Entering flies to the civ's seat world (or, once it holds several stars, follows its capital star at a zoom that shows them; re-framed only when that kind or the capital changes) and sets their pace.
   - Leaving (W, Esc, the eye, or the player selecting something else) gives the clock back as it was; the camera stays where it is.
   - A manual clock change keeps watching at the player's pace; the dock offers their pace back. A zoom or a pan stops the re-framing; the shield frames them again.
   - A watched civ that ends is no longer watched: the camera stays as it is, its card says how it ended, and the clock goes back to the player's pick a little later (dangerPace.ts). */

export interface WatchDeps {
  seed: number
  book: CivBook
  client: { readonly latest: FrameData | null }
  presence: { pick(civ: number, frame: FrameData | null): void; targetOf(civ: number, frame: FrameData | null): FocusTarget | null; hueOf(civ: number, ended: boolean): string; emblemOf(civ: number, ended: boolean, large?: boolean): string; readonly picked: number; biggest(): number }
  focus(target: FocusTarget): void
  civTab(sysId: number, planet: number | null): void
  held(): boolean
  speed: SpeedControl
  syncSpeed(): void
  selector: SelectionControl
  cam: Pick<CameraControl, 'busy' | 'flyToSelection'>
  camera: Camera
  now(): number
  /* The home world views (LB-124 W4b), for its wars. */
  world?: { readonly watch: { atWar(civ: number): boolean } }
  /* A danger of theirs slows the clock (peopleDanger.ts). */
  slowed(civ: number): boolean
  /* Called when a war beginning lowers their pace (PaceControl.dropAtOnce). */
  dropAtOnce?(): void
  /* They ended at their pace: `before` is the pick to give back. */
  ended(before: number): void
}

type PaceMode = 'theirs' | 'player'

const REFRAME_GAP_MS = 4000
const ZOOM_TOUCHED = 0.06
const PENDING_MS = 90_000

interface Framed {
  kind: FrameKind | null
  key: string
  zoom: number
  at: number
  settled: number | null
}

export class WatchMode {
  private civ = -1
  private mode: PaceMode = 'theirs'
  private before = 0
  private applied = 0
  private readonly own: OwnSelection
  private framing = true
  private framed: Framed = { kind: null, key: '', zoom: 0, at: Number.NEGATIVE_INFINITY, settled: null }
  private pending: { host: number; slot: number; until: number } | null = null
  private readonly pace: TheirPace

  constructor(private readonly d: WatchDeps) {
    this.pace = new TheirPace(d.seed)
    this.own = new OwnSelection(d.selector, () => d.now())
  }

  get active(): boolean {
    return this.civ >= 0
  }

  get watched(): number {
    return this.civ
  }

  get paceMode(): PaceMode {
    return this.mode
  }

  /* The dock's "Their pace" stop while watching: pressed at their pace, offered once the player picked their own; null when not watching. */
  get paceStop(): { on: boolean } | null {
    return this.civ < 0 ? null : { on: this.mode === 'theirs' }
  }

  /* What a save stores as the pick: the player's own, never their pace. */
  restingSpeed(current: number): number {
    return this.civ >= 0 && this.mode === 'theirs' && current > 0 ? this.before : current
  }

  /* W: stop watching, or watch the civ of the selected place, else the last one picked on the rail, else the biggest. */
  toggle(): void {
    if (this.civ >= 0) {
      this.stop()
      return
    }
    const civ = this.civOfSelection()
    this.start(civ >= 0 ? civ : this.d.presence.picked >= 0 && this.d.book.civs.has(this.d.presence.picked) ? this.d.presence.picked : this.d.presence.biggest())
  }

  /* The Watch buttons: the rail row, the Civilisation tab. Pressing it for the civ already watched stops. */
  toggleCiv(civ: number): void {
    if (civ === this.civ) {
      this.stop()
    } else {
      this.start(civ)
    }
  }

  /* First minds (the toast's action): watch the civ that rises on this world, now or once it is founded. */
  watchWorld(host: number, slot: number, where: FocusTarget): void {
    const civ = this.civOfWorld(host, slot)
    if (civ >= 0) {
      this.start(civ)
      return
    }
    this.d.focus(where)
    this.pending = { host, slot, until: this.d.now() + PENDING_MS }
  }

  start(civ: number): void {
    if (!this.d.book.civs.has(civ)) {
      return
    }
    const { speed } = this.d
    if (this.civ < 0 || this.mode === 'player') {
      this.before = speed.effective
    }
    this.civ = civ
    this.mode = 'theirs'
    this.applied = Number.NaN
    this.framing = true
    this.framed = { kind: null, key: '', zoom: 0, at: Number.NEGATIVE_INFINITY, settled: null }
    this.pending = null
    this.pace.reset()
    this.frameNow(this.d.now())
  }

  stop(): void {
    if (this.civ < 0) {
      return
    }
    const { speed } = this.d
    if (this.mode === 'theirs' && !speed.isLocked && this.before > 0) {
      speed.setRate(this.before)
      this.d.syncSpeed()
    }
    this.civ = -1
    this.pace.reset()
  }

  /* The dock's "Their pace" button: back to their pace from the player's own pick. Leaving later gives back the pick from before watching, not the nudge made from their pace. */
  backToTheirPace(): void {
    if (this.civ < 0 || this.mode === 'theirs') {
      return
    }
    this.mode = 'theirs'
    this.applied = Number.NaN
    this.pace.reset()
  }

  /* Early every tick (EventsPhase, after the pending selection): the selection check, the clock and the framing. */
  step(): void {
    const at = this.d.now()
    if (this.pending !== null) {
      const civ = at > this.pending.until ? -1 : this.civOfWorld(this.pending.host, this.pending.slot)
      if (civ >= 0) {
        this.start(civ)
      } else if (at > this.pending.until) {
        this.pending = null
      }
    }
    if (this.civ < 0) {
      return
    }
    if (this.own.changedByPlayer()) {
      this.stop()
      return
    }
    if (!this.d.book.civs.has(this.civ)) {
      this.civ = -1
      this.pace.reset()
      if (this.mode === 'theirs' && !this.d.speed.isLocked && this.before > 0) {
        this.d.ended(this.before)
      }
      return
    }
    this.stepClock(at)
    this.stepFraming(at)
  }

  private stepClock(at: number): void {
    const { speed, book } = this.d
    if (this.mode !== 'theirs' || this.d.held() || speed.isLocked) {
      return
    }
    if (!Number.isNaN(this.applied) && speed.effective !== this.applied) {
      this.mode = 'player'
      return
    }
    const info = book.civs.get(this.civ)
    if (info === undefined) {
      return
    }
    const wasWar = this.pace.slowedForWar
    const rate = this.rateBy(this.pace, info, at)
    if (rate !== this.applied) {
      if (!wasWar && this.pace.slowedForWar && rate < this.applied) {
        this.d.dropAtOnce?.()
      }
      speed.setRate(rate)
      this.applied = speed.effective
      this.d.syncSpeed()
    }
  }

  private rateBy(pace: TheirPace, info: CivInfo, at: number): number {
    const stop = pace.choose({ id: info.id, parent: info.parent, stage: info.stage, stageYear: info.stageYear, born: info.born, ice: (info.flags & CIV_FLAG.ice) !== 0 }, this.d.book.worldYear, at, this.d.world?.watch.atWar(info.id) === true)
    return rateOfStop(this.d.slowed(info.id) ? Math.min(stop, STOP.quarter) : stop)
  }

  /* The rate "their pace" would give now, afresh as backToTheirPace takes it; 0 when nobody is watched. */
  get theirRate(): number {
    const info = this.d.book.civs.get(this.civ)
    return info === undefined ? 0 : this.rateBy(new TheirPace(this.d.seed), info, this.d.now())
  }

  private stepFraming(at: number): void {
    const { cam, camera } = this.d
    if (!this.framing || cam.busy()) {
      return
    }
    const s = this.d.selector.snapshot()
    if (this.framed.settled === null) {
      this.framed.settled = camera.zoom
    } else if (Math.abs(Math.log(camera.zoom / this.framed.settled)) > ZOOM_TOUCHED || (s.star !== null && !s.following && this.own.touched)) {
      this.framing = false
      return
    }
    if (at - this.framed.at >= REFRAME_GAP_MS) {
      this.frameNow(at, false)
    }
  }

  /* Frames the civ: the seat world while it holds one star, its stars around the capital once it holds several. `force` re-frames even when nothing changed. */
  private frameNow(at: number, force = true): void {
    const { book, client, presence, selector, cam, camera } = this.d
    const frame = client.latest
    const info = book.civs.get(this.civ)
    if (frame === null) {
      return
    }
    const kind: FrameKind = info === undefined ? 'world' : frameKindOf(info)
    if (kind === 'world' || info === undefined) {
      const target = presence.targetOf(this.civ, frame)
      const subject = target?.subject
      const key = subject === undefined ? '' : `${subject.kind}:${subject.sysId ?? subject.id}:${subject.planetIndex ?? -1}`
      if (!force && kind === this.framed.kind && key === this.framed.key) {
        return
      }
      presence.pick(this.civ, frame)
      this.framed = { kind, key, zoom: 0, at, settled: null }
    } else {
      const stars = starsFrameOf(book, info, frame, camera)
      if (stars === null) {
        return
      }
      const key = `${stars.host}`
      if (!force && kind === this.framed.kind && key === this.framed.key) {
        return
      }
      selector.selectStar(stars.host)
      /* Sized again now that the card's cover is known (LB-135). */
      const zoom = starsFrameOf(book, info, frame, camera)?.zoom ?? stars.zoom
      cam.flyToSelection(zoom)
      this.d.civTab(stars.sys, null)
      this.framed = { kind, key, zoom, at, settled: null }
    }
    this.own.mark()
  }

  /* The shield: frame them again and keep framing. */
  reframe(): void {
    if (this.civ >= 0) {
      this.framing = true
      this.frameNow(this.d.now())
    }
  }

  /* One of the card's keys goes to a place of theirs: the framing stops (the player chose the view); watching goes on. */
  goTo(target: FocusTarget): void {
    this.d.focus(target)
    this.framing = false
    this.own.mark()
  }

  /* Something new happened to them: many of these a second slow their pace. */
  noteShown(at: number): void {
    this.pace.noteShown(at)
  }

  private civOfWorld(host: number, slot: number): number {
    for (const info of this.d.book.civs.values()) {
      if (info.homeHost === host && info.slot === slot) {
        return info.id
      }
    }
    return -1
  }

  private civOfSelection(): number {
    const frame = this.d.client.latest
    const s = this.d.selector.snapshot()
    if (frame === null || s.star === null) {
      return -1
    }
    const i = indexOfId(frame.id, frame.count, s.star)
    if (i < 0) {
      return -1
    }
    const sysId = frame.sysId[i] >= 0 ? frame.sysId[i] : frame.id[i]
    const place = civPlaceOf(this.d.book, sysId, frame.id[i], this.d.selector.planet?.index ?? null)
    return place === null ? -1 : place.civ
  }
}
