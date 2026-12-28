import { mix } from '../../base/math'
import { Dissolve } from '../../base/dissolve'
import { enlarge } from '../../base/enlarge'
import { Screen } from '../../base/screen'
import { paintPlaces } from '../../flight/point/paintPlaces'
import { OUTREACH } from '../../flight/point/pointing.constants'
import { paintPointer } from '../../paint/pointer'
import { PLACE } from '../berth.constants'
import { paintBeacons } from '../faults/look/trail'
import type { Spot } from '../hands'
import { paintSmallLine } from '../line/paintLine'
import { KeeperPaint } from '../keeper/look/paintKeeper'
import { paintPanes } from '../keeper/look/paintPanes'
import type { StationPorts } from './ports'
import type { StationScene } from '../stationScene'
import type { Walker } from '../walk/walker'
import { StationZoom } from '../zoom/stationZoom'
import { laySky, layWorld, worldR } from '../view/beyond'
import { paintFore } from '../view/fore'
import { paintLamp, StationPaint, type Shown } from '../view/paintStation'
import { paintSmallPilot } from '../view/pilotPose'
import { BEYOND, FADE_S } from '../view/view.constants'

/* How the tip hangs in the sail. */
const TIP_LIES = -0.9

/* The picture of a station on foot: near, whole or from afar, and what lies over her sill. */
export class ScenePaint {
  private readonly paints: StationPaint
  private readonly old: KeeperPaint | null
  private readonly sky = new Screen()
  private readonly whole = new Screen()
  private readonly half = new Screen()
  /* The far sky is to be painted anew. */
  skyDue = true
  /* The picture before one that came all at once. */
  private readonly fade = new Dissolve()
  private seenZ = 0
  private fadeAt = -FADE_S

  constructor(private readonly of: StationScene, private readonly ports: StationPorts) {
    this.paints = new StationPaint(of.sheets)
    this.old = of.keeper === null ? null : new KeeperPaint(of.keeper, of.sheets)
  }

  /* Which way he looks with his lamp. */
  look(dt: number, walker: Walker, at: Spot | null): void {
    this.paints.look(dt, walker, at, this.ports.calm)
  }

  paint(s: Screen, nowS: number): void {
    const { of, of: { eyes, w, h, t: now } } = this
    if (this.skyDue || this.sky.w !== w || this.sky.h !== h) {
      this.skyDue = false
      this.sky.size(w, h, false)
      this.ports.sky(this.sky)
    }
    if (this.leaps) {
      this.fade.take(s)
      this.fadeAt = now
    }
    this.seenZ = eyes.z
    const left = eyes.left(w)
    const top = eyes.top(h)
    if (eyes.z < 1) {
      this.small(s, nowS)
    } else if (eyes.z === 1) {
      this.compose(s, -left, -top, nowS)
    } else {
      const { x, y } = { x: Math.floor(left), y: Math.floor(top) }
      const t = eyes.z >= 1.999 ? this.half : this.whole
      t.size(t === this.half ? Math.ceil(w / 2) + 2 : w, t === this.half ? Math.ceil(h / 2) + 2 : h, false)
      this.compose(t, -x, -y, nowS)
      enlarge(s, t, left - x, top - y, eyes.z)
    }
    if (eyes.z >= 1 && of.manned) {
      this.old?.strikes(s, (x, y) => of.onPicture(x, y), of.open)
    }
    this.fade.over(s, 1 - (now - this.fadeAt) / FADE_S)
  }

  /* For eyes that want less motion each nearness comes at a stroke; and the rooms are not seen from farther than their own cells. */
  private get leaps(): boolean {
    const { of: { eyes: { z }, open, manned }, seenZ, ports: { calm } } = this
    return calm ? z !== seenZ : manned && open > 0 && seenZ > 0 && z < 1 !== seenZ < 1
  }

  private compose(s: Screen, X: number, Y: number, nowS: number): void {
    const { of, of: { eyes: { gone }, relay, walker }, ports, ports: { view }, paints } = this
    laySky(s, this.sky, gone.x, gone.y)
    layWorld(s, ports.world(BEYOND.r, nowS), X, Y, gone.x, gone.y)
    view?.behind(s, X, Y, 1)
    of.wreck?.behind(s, X, Y, 1)
    if (!of.manned) {
      this.empty(s, X, Y)
      return
    }
    const { shown } = this
    paints.paint(s, X, Y, view === null ? of.open : 0, shown)
    if (of.open > 0) {
      relay?.within(s, X, Y, of.open, of.sheets, { t: of.t, calm: ports.calm })
      this.old?.greets(s, X, Y, paints.seen)
    }
    ports.ship(s, X, Y, 1)
    view?.over(s, X, Y, 1, walker.middle)
    if (view === null) {
      this.lights(s, X, Y)
    }
    paintFore(s, X, Y, shown)
    if (paints.seen !== null) {
      this.old?.before(s, X, Y, paints.seen)
    }
    view?.hand(s, X, Y, walker.middle, walker.left)
  }

  /* As the flight's own picture has it. */
  private empty(s: Screen, X: number, Y: number): void {
    const { of: { sheets }, ports: { view, ship } } = this
    sheets.lay(s, X, Y, 0)
    if (view === null) {
      this.lights(s, X, Y)
    }
    view?.over(s, X, Y, 1, null)
    view?.before(s)
    ship(s, X, Y, 1)
  }

  /* All of it smaller, painted as it is seen; its world keeps its place under her. */
  private small(s: Screen, nowS: number): void {
    const { of: { eyes, eyes: { gone, z, zoom }, plan: { dock, lamp: at }, relay, wreck, faults, t, w, h }, ports, ports: { view, far, calm } } = this
    const [X, Y] = [-Math.round(eyes.x * z - w / 2), -Math.round(eyes.y * z - h / 2)]
    const close = StationZoom.close(z, zoom.least)
    laySky(s, this.sky, gone.x * close, gone.y * close)
    const r = worldR(close)
    const [wx, wy] = [dock.x * z + mix(PLACE.x * -r - BEYOND.x, -dock.x, close), dock.y * z + mix(PLACE.y * -r - BEYOND.y, -dock.y, close)]
    layWorld(s, ports.world(r, nowS), X + Math.round(wx), Y + Math.round(wy), gone.x * close, gone.y * close, r)
    view?.behind(s, X, Y, z)
    wreck?.behind(s, X, Y, z)
    far?.paint(s, X, Y, z, 1)
    if (view === null) {
      far?.lamp(s, X, Y, z, 1, { t, calm, at })
      paintBeacons(s, X, Y, faults, { g: z, a: 1 })
      relay?.paint(s, X, Y, z, 1, { t, calm })
      wreck?.over(s, X, Y, z)
      this.keeps(s, X, Y, z)
    }
    ports.ship(s, X, Y, z)
    view?.over(s, X, Y, z, null)
    this.him(s, X, Y, z)
    view?.before(s)
  }

  /* What one sees of the old one from outside. */
  private keeps(s: Screen, X: number, Y: number, g: number): void {
    const { of: { keeper, open } } = this
    if (keeper !== null) {
      paintPanes(s, X, Y, g, keeper.panes, 1 - open)
    }
    if (g === 1) {
      this.old?.door(s, X, Y)
    }
  }

  /* He himself, as small as all of it. */
  him(s: Screen, X: number, Y: number, z: number): void {
    paintSmallPilot(s, this.of.walker, X, Y, z)
    paintSmallLine(s, X, Y, z, this.of.line)
  }

  /* What shines of itself. X, Y is where the station's middle stands. */
  lights(s: Screen, X: number, Y: number): void {
    const { of: { plan: { lamp }, relay, wreck, faults, t }, ports: { calm } } = this
    paintLamp(s, X + lamp.x, Y + lamp.y, { t, calm, burns: faults?.unease.lamps ?? 1 })
    paintBeacons(s, X, Y, faults, { g: 1, a: 1 })
    relay?.paint(s, X, Y, 1, 1, { t, calm })
    wreck?.over(s, X, Y, 1)
    this.keeps(s, X, Y, 1)
    if (relay !== null && relay.wants !== null) {
      for (const { x, y } of [relay.wants, this.tip ?? relay.wants]) {
        relay.glint(s, X + x, Y + y, { t, calm })
      }
    }
  }

  /* Where the tip of the rod is: where it was caught, or with him. */
  private get tip(): Spot | null {
    const { carry, lying } = this.of
    return [...lying.all, ...carry.behind, ...(carry.going === null ? [] : [carry.going])].find((k) => k.load === 'tip') ?? null
  }

  private get shown(): Shown {
    const { of: { walker, loose, carry, fetcher, led, hands, line, lying: lies, faults, keeper, open, t }, ports } = this
    const lying: Shown['lying'][number][] = []
    for (const { load, x, y, rests } of lies.all) {
      if (load !== 'small') {
        lying.push({ is: load, x, y, turn: load === 'chart' || rests === true ? 0 : load === 'tip' ? TIP_LIES : Math.sin(t * 0.13 + x) * 0.6 })
      }
    }
    return { walker, loose, carry, fetcher, led, hands, line, lying, small: carry.has('small') ? null : ports.kept.small, faults, old: this.old, shades: keeper?.shades ?? 1, power: keeper?.ways?.power ?? 1, housed: ports.view === null ? 0 : open, t, calm: ports.calm }
  }

  /* What lies over her sill too: the light of what went into her, and the pointer. */
  over(s: Screen): void {
    const { of, of: { byHand, errands, line, eyes, faults, yard, manned, plan: { dock } }, ports: { input } } = this
    if (manned) {
      of.afloat.paint(s)
    }
    of.gifts.paint(s, of.onPicture(dock.x, dock.y))
    if (manned && !input.mouse && eyes.z >= 1) {
      const all = errands.takers.map((k) => ({ ...k, ...of.onPicture(k.x, k.y) }))
      const { place } = byHand
      const on = place === null ? null : of.onPicture(place.x, place.y)
      paintPlaces(s, all, on === null ? null : (all.find((k) => k.x === on.x && k.y === on.y) ?? on), of.t, eyes.z)
    }
    if (input.seen) {
      const far = byHand.now === null ? line.free && line.aim.beyond : byHand.now.far
      const burns = (faults?.torch.flame ?? yard?.weld.flame ?? null) !== null
      paintPointer(s, input.mx, input.my, input.held || input.grips, input.shows * (far ? OUTREACH.cross : 1), byHand.kind(burns))
    }
  }
}
