import { CIV_FLAG } from '../features/civs/frame'
import type { Camera } from '../render/camera'
import type { FocusTarget } from '../ui/feedTypes'
import { indexOfId } from '../ui/selection'
import type { SpeedControl } from '../ui/speed'
import type { TipLayer } from '../ui/tooltip'
import type { CivTabView } from '../ui/civTab'
import { LifeCard, type LifeHost } from '../ui/lifeCard'
import type { StripMark } from '../ui/lifeLine.types'
import type { FrameData } from '../worker/protocol'
import type { CameraControl } from './cameraControl'
import type { CivBook } from './civBook'
import { civPlaceOf } from './civCard'
import type { CivTimeline } from './civTimeline'
import type { SelectionControl } from './selectionControl'
import { rateOfStop, TheirPace } from './theirPace'
import { frameKindOf, starsFrameOf, type FrameKind } from './watchFraming'
import { heirIdsOf, stripViewOf } from './watchStripView'
import { WorldStrip, type WorldStripPort } from './worldStrip'

/* Watch mode (LB-124, the owner's pick 7): one civilisation followed with its life line on the card and the "their pace" clock stop. It owns the watch state: which civ, whether the clock is at their pace or the player's own pick, the pick to give back, and how the camera frames them. Selection and flights go through SelectionControl and CameraControl (one writer each, LB-16); the clock through SpeedControl and the page's one pace sender.
   - Entering flies to the civ's seat world (or, once it holds several stars, follows its capital star at a zoom that shows them; re-framed only when that kind or the capital changes), opens the card on Civilisation, sets their pace and shows the life line in the card's place.
   - Leaving (W, Esc, the Watching key, or the player selecting something else) gives the clock back as it was and the card its place; the camera stays where it is.
   - A manual clock change keeps watching at the player's pace; the dock offers their pace back. A zoom or a pan stops the re-framing and keeps the life line; the emblem frames them again.
   - A watched civ that ends shows its end on the life line, then watching ends by itself after a few unpaused seconds. One that shatters into breakaways shows its heirs' emblems beside its grey end (a click watches that heir); after a short unpaused beat watching passes to the largest heir by itself, with the parent's grey emblem beside the heir's for a few seconds. The clock mode carries over, and the camera follows only if it was still framing (a player who took the camera keeps it). */

export interface WatchDeps {
  seed: number
  ui: HTMLElement
  tips: TipLayer
  book: CivBook
  timeline: CivTimeline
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
  reduced(): boolean
  now(): number
  /* The home world views (LB-124 W4b): the life line's world row and look back. */
  world?: WorldStripPort
  /* The card (LB-135): the life line stands in its place. */
  card: { readonly life: LifeHost; readonly spot: { measure(): void } }
  peopleOf(civ: number, frame: FrameData): CivTabView
  /* Called when a war beginning lowers their pace (PaceControl.dropAtOnce). */
  dropAtOnce?(): void
}

type PaceMode = 'theirs' | 'player'

const REFRAME_GAP_MS = 4000
const ZOOM_TOUCHED = 0.06
const END_HOLD_MS = 6000
const HANDOVER_MS = 3000
const FROM_MS = 6000
const FADE_MS = 900
const PENDING_MS = 90_000
const RENDER_MS = 250
const RECENT_INPUT_MS = 400

interface Framed {
  kind: FrameKind | null
  key: string
  zoom: number
  at: number
  settled: number | null
}

export class WatchMode {
  readonly life: LifeCard
  private civ = -1
  private mode: PaceMode = 'theirs'
  private before = 0
  private applied = 0
  private selKey = ''
  private ownAt = 0
  private inputAt = Number.NEGATIVE_INFINITY
  private framing = true
  private framed: Framed = { kind: null, key: '', zoom: 0, at: Number.NEGATIVE_INFINITY, settled: null }
  private endedFor = 0
  private lastStep = 0
  private leavingAt: number | null = null
  private renderAt = 0
  private renderRev = -1
  private pending: { host: number; slot: number; until: number } | null = null
  private from = -1
  private fromUntil = 0
  private readonly pace: TheirPace
  private readonly world: WorldStrip | null

  constructor(private readonly d: WatchDeps) {
    this.pace = new TheirPace(d.seed)
    this.life = new LifeCard(d.ui, d.tips, d.card.life, {
      stop: () => this.stop(),
      frame: () => this.reframe(),
      jump: (mark) => this.jump(mark),
      shown: (at, mark) => {
        if (mark.rare || mark.kind === 'patternStart' || mark.kind === 'patternEnd') {
          this.pace.noteShown(at)
        }
      },
      heir: (civ) => this.handOver(civ),
      turned: () => {
        this.world?.shut()
        d.card.spot.measure()
      },
      look: (stage, at) => this.world?.openStage(stage, at),
      lookYear: (key, at) => this.world?.openYear(key, at),
      lookEarlier: (civ, index, at) => this.world?.openEarlier(civ, index, at),
    })
    this.world = d.world === undefined ? null : new WorldStrip({ seed: d.seed, port: d.world, parent: d.ui, strip: this.life.root, tips: d.tips, born: (civ) => d.book.civs.get(civ)?.born ?? d.book.epitaphs.get(civ)?.born ?? 0, lives: (civ) => d.book.civs.has(civ), now: d.now, emblem: (civ) => d.presence.emblemOf(civ, !d.book.civs.has(civ)) })
    if (typeof window !== 'undefined') {
      for (const type of ['pointerdown', 'keydown', 'wheel'] as const) {
        window.addEventListener(type, () => { this.inputAt = d.now() }, { capture: true, passive: true })
      }
    }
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
    if (civ < 0 || (!this.d.book.civs.has(civ) && !this.d.book.epitaphs.has(civ))) {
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
    this.endedFor = 0
    this.leavingAt = null
    this.renderRev = -1
    this.pending = null
    this.from = -1
    this.pace.reset()
    this.life.open(civ)
    this.frameNow(this.d.now())
  }

  /* Watching passes from a civ that broke apart to one of its heirs: the clock mode and the pick to give back stay, and the camera moves only if it was still framing. */
  private handOver(child: number): void {
    if (this.civ < 0 || !this.d.book.civs.has(child)) {
      return
    }
    const at = this.d.now()
    this.from = this.civ
    this.fromUntil = at + FROM_MS
    this.civ = child
    this.applied = Number.NaN
    this.endedFor = 0
    this.leavingAt = null
    this.renderRev = -1
    this.pace.reset()
    if (this.framing) {
      this.frameNow(at)
    }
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
    this.leavingAt = null
    this.pace.reset()
    this.world?.close()
    this.life.hide()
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
    const dt = Math.max(0, at - this.lastStep)
    this.lastStep = at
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
    if (!this.checkSelection(at)) {
      return
    }
    const info = this.d.book.civs.get(this.civ)
    if (this.leavingAt !== null) {
      if (at >= this.leavingAt) {
        this.stop()
      }
      return
    }
    if (info === undefined) {
      if (!this.d.speed.paused) {
        this.endedFor += dt
      }
      const heirs = heirIdsOf(this.d.book, this.civ)
      if (heirs.length > 0 && this.endedFor >= HANDOVER_MS) {
        this.handOver(heirs[0])
      } else if (heirs.length === 0 && this.endedFor >= END_HOLD_MS) {
        this.leaveGently(at)
      }
      return
    }
    this.stepClock(at)
    this.stepFraming(at)
  }

  /* A question takes the card's place: the look-back window over it shuts. */
  shutLook(): void {
    this.world?.shut()
  }

  private leaveGently(at: number): void {
    if (this.d.reduced()) {
      this.stop()
      return
    }
    this.life.fadeOut()
    this.leavingAt = at + FADE_MS
  }

  /* False when the player selected something else (watching ends). A change nobody asked for (a star died, a world went rogue) is taken as the new view. */
  private checkSelection(at: number): boolean {
    const key = this.selectionKey()
    if (key === this.selKey) {
      return true
    }
    if (this.inputAt > this.ownAt && at - this.inputAt < RECENT_INPUT_MS) {
      this.stop()
      return false
    }
    this.selKey = key
    return true
  }

  private selectionKey(): string {
    const s = this.d.selector.snapshot()
    return `${s.star}|${s.planet}|${s.galaxy}`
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
    const stop = this.pace.choose({ id: info.id, parent: info.parent, stage: info.stage, stageYear: info.stageYear, born: info.born, ice: (info.flags & CIV_FLAG.ice) !== 0 }, book.worldYear, at, this.d.world?.watch.atWar(this.civ) === true)
    const rate = rateOfStop(stop)
    if (rate !== this.applied) {
      if (!wasWar && this.pace.slowedForWar && rate < this.applied) {
        this.d.dropAtOnce?.()
      }
      speed.setRate(rate)
      this.applied = speed.effective
      this.d.syncSpeed()
    }
  }

  private stepFraming(at: number): void {
    const { cam, camera } = this.d
    if (!this.framing || cam.busy()) {
      return
    }
    const s = this.d.selector.snapshot()
    if (this.framed.settled === null) {
      this.framed.settled = camera.zoom
    } else if (Math.abs(Math.log(camera.zoom / this.framed.settled)) > ZOOM_TOUCHED || (s.star !== null && !s.following && this.inputAt > this.ownAt)) {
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
    this.selKey = this.selectionKey()
    this.ownAt = this.d.now()
  }

  /* The emblem: frame them again and keep framing. */
  private reframe(): void {
    if (this.civ < 0) {
      return
    }
    this.framing = true
    this.frameNow(this.d.now())
  }

  /* A pictogram's click: go where it happened. The framing stops (the player chose the view); watching goes on. */
  private jump(mark: StripMark): void {
    const frame = this.d.client.latest
    const place = mark.place as { sys?: number; civ?: number } | null
    let target: FocusTarget | null = null
    if (place !== null && place.sys !== undefined && frame !== null) {
      const i = this.d.book.indexOfSys.get(place.sys)
      target = i === undefined ? null : { subject: { kind: 'system', id: place.sys, sysId: place.sys }, x: frame.x[i], y: frame.y[i], time: frame.time }
    } else if (place !== null && place.civ !== undefined) {
      target = this.d.presence.targetOf(place.civ, frame)
    }
    if (target === null) {
      return
    }
    this.d.focus(target)
    this.framing = false
    this.selKey = this.selectionKey()
    this.ownAt = this.d.now()
  }

  /* In the HUD phase: the life line, rebuilt when the civ's timeline changed or every RENDER_MS (the fill and the now line move). */
  render(): void {
    if (this.civ < 0) {
      return
    }
    this.world?.tick()
    this.life.sync(this.civ)
    const at = this.d.now()
    const rev = this.d.timeline.revOf(this.civ)
    if (rev === this.renderRev && at < this.renderAt) {
      return
    }
    this.renderRev = rev
    this.renderAt = at + RENDER_MS
    const track = this.life.trackSize
    const view = stripViewOf({ track, seed: this.d.seed, book: this.d.book, timeline: this.d.timeline, hueOf: (civ, ended) => this.d.presence.hueOf(civ, ended), emblemOf: (civ, ended, large) => this.d.presence.emblemOf(civ, ended, large), from: at < this.fromUntil ? this.from : -1 }, this.civ, this.d.book.worldYear)
    if (view === null) {
      this.stop()
      return
    }
    this.life.root.dataset.civ = String(this.civ)
    this.life.root.dataset.mode = this.mode
    this.life.root.dataset.stage = view.ended ? 'ended' : String(this.d.book.civs.get(this.civ)?.stage ?? -1)
    this.world?.decorate(view, this.civ, track.width, track.scale)
    const frame = this.d.client.latest
    this.life.render(view, frame === null ? null : this.d.peopleOf(this.civ, frame), at, this.d.reduced())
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
