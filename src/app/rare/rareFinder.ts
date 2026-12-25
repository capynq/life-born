import type { Camera } from '../../render/camera'
import { nearImage } from '../../render/period'
import type { GalaxyList, RarePart } from '../../ui/galaxyList'
import type { RareKind } from '../../ui/rareKinds.constants'
import { RarePicture } from '../../ui/rarePicture'
import { RareStep } from '../../ui/rareStep'
import type { RareTileView } from '../../ui/rareTile'
import { RARE_SMALL_ART } from '../../ui/rareTile.constants'
import { RareTiles } from '../../ui/rareTiles'
import type { ToastSink } from '../../ui/toastPolicy'
import type { TipLayer } from '../../ui/tooltip'
import { indexOfId } from '../../ui/selection'
import { workWithin } from '../../render/relief/bakeBudget'
import type { FrameData } from '../../worker/protocol'
import { pairFactsAt } from '../selfFocus'
import type { SelectionControl } from '../selectionControl'
import type { WorldLookup } from '../worldLookup'
import { TILES_EVERY_MS } from './rare.constants'
import type { RareBook } from './rareBook'
import type { RareFirsts } from './rareFirsts'
import { goToRare, type RareGoDeps } from './rareGo'
import { entryOf, RARE_KINDS, type RareBody } from './rareKinds'
import { rareLookOf } from './rareLooks'
import { RareRoute, sameBody } from './rareRoute'

export interface RareFinderDeps extends RareGoDeps {
  seed: number
  tips: TipLayer
  book: RareBook
  firsts: RareFirsts
  toasts: Pick<ToastSink, 'push'>
  camera: Pick<Camera, 'x' | 'y'>
  client: { readonly latest: FrameData | null }
  selector: RareGoDeps['selector'] & Pick<SelectionControl, 'snapshot' | 'cameFrom'>
  lookup: RareGoDeps['lookup'] & Pick<WorldLookup, 'slotAt' | 'hostSpecOf' | 'worldStateOf' | 'hostLookOf'>
}

type Panel = Pick<GalaxyList, 'isOpen' | 'folded' | 'fold' | 'close'>

/* Pictures on toasts that may still come up: a few, the newest. */
const TOASTS_KEPT = 4

/* The finder's rare things (LB-144): what there is now, the tiles and the bar, the way from one to the next, and the word on the first of each kind. */
export class RareFinder {
  readonly part: RarePart
  private readonly route = new RareRoute()
  /* The body the bar last flew to. */
  private went: RareBody | null = null
  /* The body each tile shows, for as long as it is there. */
  private readonly examples = new Map<RareKind, RareBody>()
  /* The one its picture was last made of. */
  private readonly made = new Map<RareKind, RareBody>()
  private readonly toasted: { kind: RareKind; body: RareBody; picture: RarePicture }[] = []
  private panel: Panel | null = null
  private nextAt = Number.NEGATIVE_INFINITY
  private looks = 0

  constructor(private readonly d: RareFinderDeps) {
    this.part = {
      tiles: new RareTiles((kind) => this.pick(kind)),
      bar: new RareStep(d.tips, (way) => this.stepOn(way), () => this.panel?.fold(false)),
    }
  }

  join(panel: Panel): void {
    this.panel = panel
  }

  /* Every frame, also with the panel closed: the firsts are told from the same lists. */
  refresh(at: number, frame: FrameData | null): void {
    if (frame === null) {
      return
    }
    this.keepUp()
    const realTime = at / 1000
    this.d.book.step(frame, realTime)
    if (this.d.book.looks !== this.looks) {
      this.looks = this.d.book.looks
      this.renew(frame, realTime)
    }
    for (const { kind, body, picture } of this.toasted) {
      if (picture.node.isConnected) {
        this.paint(picture, kind, body, frame, at)
      }
    }
    if (this.panel?.isOpen !== true) {
      this.makeAhead(frame, at)
      return
    }
    if (this.panel.folded) {
      this.showBar(frame, at)
    } else {
      this.showTiles(frame, at)
    }
  }

  /* What the bar flew to can go on as another body: its star ends, or it is torn away from it. */
  private keepUp(): void {
    const { selector } = this.d
    const { star } = selector.snapshot()
    if (this.went !== null && star !== null && selector.cameFrom(this.went.id)) {
      this.went = { ...this.went, id: star, sun: null }
    }
  }

  private showTiles(frame: FrameData, at: number): void {
    const { tiles } = this.part
    if (at >= this.nextAt) {
      this.nextAt = at + TILES_EVERY_MS
      tiles.update(this.views())
    }
    tiles.paint((picture, kind) => {
      const body = this.examples.get(kind)
      return body === undefined || this.paint(picture, kind, body, frame, at)
    })
  }

  /* With the panel closed, a step a frame for the first tile that has no picture yet, so that opening it finds them made. */
  private makeAhead(frame: FrameData, at: number): void {
    for (const [kind, body] of this.examples) {
      if (this.made.get(kind) !== body) {
        workWithin(() => {
          if (this.paint(this.part.tiles.pictureOf(kind), kind, body, frame, at)) {
            this.made.set(kind, body)
          }
          return false
        })
        return
      }
    }
  }

  /* The bar goes when the player chooses something else than what it flew to, not when that is rare no longer. */
  private showBar(frame: FrameData, at: number): void {
    const { went } = this
    const { kind } = this.route
    if (kind === null || went === null || this.d.selector.snapshot().star !== went.id) {
      this.panel?.close()
      return
    }
    this.part.bar.update(this.viewOf(kind))
    this.part.bar.paint((picture) => this.paint(picture, kind, went, frame, at))
  }

  private views(): RareTileView[] {
    return RARE_KINDS.filter(({ kind }) => this.d.book.of(kind).length > 0).map(({ kind }) => this.viewOf(kind))
  }

  private viewOf(kind: RareKind): RareTileView {
    return { kind, count: this.d.book.of(kind).length, at: this.route.kind === kind ? this.route.at : 0 }
  }

  /* False while the picture is still being made. */
  private paint(picture: RarePicture, kind: RareKind, body: RareBody, frame: FrameData, at: number): boolean {
    const look = rareLookOf(this.d.seed, frame, this.d.lookup, kind, body, at / 1000)
    if (look !== null && !picture.show(look, at / 1000)) {
      return false
    }
    picture.paint(at)
    return true
  }

  /* After each whole look at the universe. */
  private renew(frame: FrameData, realTime: number): void {
    for (const { kind, not } of RARE_KINDS) {
      const bodies = this.d.book.of(kind)
      const had = this.examples.get(kind)
      if (had === undefined || !bodies.some((body) => sameBody(body, had))) {
        const other = (not ?? []).flatMap((one) => this.d.book.of(one))
        const near = this.nearest(bodies.filter((body) => !other.some((one) => sameBody(one, body))), frame) ?? this.nearest(bodies, frame)
        if (near === null) {
          this.examples.delete(kind)
        } else {
          this.examples.set(kind, near)
        }
      }
    }
    if (this.route.kind !== null) {
      this.route.sync(this.d.book.of(this.route.kind))
    }
    this.tellFirst(frame, realTime)
  }

  private tellFirst(frame: FrameData, realTime: number): void {
    const first = this.d.firsts.next(RARE_KINDS.map(({ kind }) => kind), (kind) => this.d.book.of(kind), (bodies) => this.nearest(bodies, frame), realTime)
    if (first === null) {
      return
    }
    const { kind, body, message } = first
    const picture = new RarePicture(RARE_SMALL_ART)
    this.toasted.push({ kind, body, picture })
    this.toasted.splice(0, this.toasted.length - TOASTS_KEPT)
    this.d.toasts.push([{ ...message, picture: picture.node, where: { subject: { kind: 'star', id: body.id }, x: body.x, y: body.y, time: frame.time } }], () => {
      const now = this.d.book.of(kind).filter((one) => this.there(kind, one))
      const to = now.find((one) => sameBody(one, body)) ?? this.nearest(now, this.d.client.latest ?? frame) ?? (this.there(kind, body) ? body : null)
      if (to !== null) {
        goToRare(this.d, kind, to)
      }
    })
  }

  private distance(body: RareBody, frame: FrameData): number {
    const { camera } = this.d
    return Math.hypot(nearImage(body.x, camera.x, frame.period) - camera.x, nearImage(body.y, camera.y, frame.period) - camera.y)
  }

  private nearest(bodies: readonly RareBody[], frame: FrameData): RareBody | null {
    let best: RareBody | null = null
    let least = Infinity
    for (const body of bodies) {
      const distance = this.distance(body, frame)
      if (distance < least) {
        least = distance
        best = body
      }
    }
    return best
  }

  /* One of a pair is there while the pair is: after that it is a body by itself, listed at the next look. */
  private there(kind: RareKind, { id, planet, sun }: RareBody): boolean {
    const frame = this.d.client.latest
    const at = frame === null ? -1 : indexOfId(frame.id, frame.count, id)
    if (frame === null || at < 0 || (sun !== null && pairFactsAt(this.d.seed, frame, at, sun, false) === null)) {
      return false
    }
    const slot = planet === null ? null : this.d.lookup.slotOfStar(id, planet)
    if (slot !== null && slot.state !== 'present') {
      return false
    }
    return entryOf(kind).still?.(id, slot?.planet ?? null) ?? true
  }

  private pick(kind: RareKind): void {
    if (this.route.kind === kind) {
      this.stepOn(1)
    } else {
      this.begin(kind, this.examples.get(kind) ?? null)
      this.step(1)
    }
  }

  private begin(kind: RareKind, first: RareBody | null): void {
    const frame = this.d.client.latest
    if (frame !== null) {
      const { star } = this.d.selector.snapshot()
      this.route.begin(kind, this.d.book.of(kind), (body) => this.distance(body, frame), first, (body) => body.id === star)
    }
  }

  /* From a body that has left its list the way goes on to the nearest. */
  private stepOn(way: 1 | -1): void {
    const { kind, stop } = this.route
    if (kind !== null && stop === null && this.went !== null && this.d.selector.snapshot().star === this.went.id) {
      this.begin(kind, null)
      this.step(1)
    } else {
      this.step(way)
    }
  }

  private step(way: 1 | -1): void {
    const { kind } = this.route
    const body = kind === null ? null : this.route.step(way, (one) => this.there(kind, one))
    if (kind !== null && body !== null) {
      goToRare(this.d, kind, body)
      this.went = body
      this.panel?.fold(true)
    }
  }
}
