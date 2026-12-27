import { clamp, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import type { Input } from '../../flight/input'
import { Answerers } from '../../force/answerers'
import type { Target } from '../../force/force'
import type { Gear } from '../../gear/gear'
import type { Act } from '../../hints/cue'
import { Fetcher } from '../../station/drone'
import { Feats } from '../../station/feats'
import { Hands, type Spot } from '../../station/hands'
import type { Load } from '../../station/loads/carry.constants'
import { ARM } from '../../station/loads/carry.constants'
import { Carry } from '../../station/loads/carry'
import type { Solid } from '../../station/walk/solid'
import { still, Walker } from '../../station/walk/walker'
import { DAY, LOOK, NOON, STAND, UNDER } from '../belt.constants'
import { hollow, type Great, type Lode } from '../family'
import type { Relief } from '../look/relief'
import type { Patch } from '../look/slab'
import type { TurningSky } from '../look/turningSky'
import { Cord } from './cord'
import { RockGrip } from './grip'
import { groundOf, standOn } from './ground'
import { paintRock } from './paintRock'
import { Perils } from './peril/perils'
import { Pieces, type Piece } from './pieces'
import { BOARDS, CUES, PASSER } from './rock.constants'
import { Seam } from './flame/seam'
import { Torchlight } from './flame/torchlight'
import { Working } from './flame/working'
import { KEYS } from '../../flight/keys.constants'

export interface RockPorts {
  input: Input
  calm: boolean
  gear: Gear
  /* The light of her star. */
  star: RGB
  /* The far sky, made to turn; `y` is where in the picture it turns. */
  sky(w: number, h: number, y: number): TurningSky
  relief(g: Great): Relief
  /* The same from afar. */
  small(g: Great): Relief
  inks(g: Great): Uint32Array
  hue(g: Great): RGB
  /* His ship, lying at a place of the picture; `light` is where her star stands, `night` how much of it is kept from her, and `lean` how far she is tipped. */
  ship(s: Screen, x: number, y: number, light: number, night: number, lean: number): void
  /* The lump is out of the stone, or the slab off it. */
  freed(g: Great, lode: Lode): void
  bared(g: Great): Patch | null
  /* Her hooks hold for good, and whether they did before. */
  set: boolean
  fast(): void
  /* Another rock, which will come by. */
  other: Great
  /* A piece has gone from the rock into space. */
  strays(g: Great, p: Piece): void
  /* What he brought is in her, and where it was in the stone. */
  gives(g: Great, load: Load, lode: Lode): void
  did(act: Act): void
  done(): void
}

/* On a great rock that she hangs on: the picture turns with it, and he is out there on the cord with his torch. */
export class RockScene {
  readonly ground: Solid
  readonly walker: Walker
  readonly hands: Hands
  readonly carry: Carry
  readonly fetcher: Fetcher
  readonly cord: Cord
  readonly torch = new Torchlight()
  readonly seam: Seam
  readonly perils: Perils
  readonly working: Working
  readonly pieces = new Pieces()
  readonly grip: RockGrip
  /* Where each thing on his cord was in the stone, in the same order. */
  private readonly tows: Lode[] = []
  t = 0
  /* Where her star stands now, and how far the sky has turned. */
  star: number
  turned = 0
  /* He is out of her. */
  out = false
  /* What he goes to do. */
  errand: Target | 'ship' | null = null
  private readonly answerers = new Answerers()
  /* It rests while he works, so the seam stays under the pointer. */
  private readonly view = new Soft(0, LOOK.eager)
  private readonly feats = new Feats()
  private w = 720
  private h = 450

  constructor(private readonly ports: RockPorts, readonly rock: Great, star: number) {
    this.star = ports.calm ? NOON : star
    this.ground = groundOf(rock.line)
    this.walker = new Walker(this.ground, ports.calm)
    this.hands = new Hands(ports.input)
    this.carry = new Carry(this.ground)
    this.fetcher = new Fetcher(this.ground.plan, true)
    this.cord = new Cord(this.walker, ports.gear)
    this.seam = new Seam(rock, this.walker, this.torch, (lode, whole) => this.freed(lode, whole))
    this.perils = new Perils({
      rock, walker: this.walker, torch: this.torch, other: ports.other, set: ports.set,
      bared: () => ports.bared(rock), fast: () => ports.fast(), nudged: (way) => this.nudged(way),
    })
    for (const k of [this.seam, this.perils.tethers, this.cord]) {
      this.answerers.add(k)
    }
    this.grip = new RockGrip(this, ports.input, ports.gear)
    this.working = new Working(this.walker, ports.gear, this.answerers)
  }

  fit(s: Screen): void {
    this.w = s.w
    this.h = s.h
  }

  /* Where the rock's middle stands in the picture. */
  get at(): Spot {
    const shakes = this.ports.calm ? 0 : this.perils.shake.y
    return { x: Math.round(this.w / 2) - Math.round(this.view.x), y: Math.round(this.h / 2) + UNDER + shakes }
  }

  get pointer(): Spot {
    const { at, ports: { input } } = this
    return { x: input.mx - at.x, y: input.my - at.y }
  }

  /* How much of the star is on this side: 0 in the rock's own night. */
  get day(): number {
    return smooth(0.12, -0.3, Math.sin(this.star))
  }

  begin(): void {
    this.out = true
    this.walker.start()
    this.walker.left = false
    this.errand = null
    this.hands.forget()
  }

  step(dt: number): void {
    const { ports, walker, perils } = this
    this.t += dt
    if (!ports.calm) {
      const a = ((TAU / DAY.overS) * smooth(0, DAY.beginsS, this.t) + perils.turns) * dt
      this.star += a
      this.turned += a
    }
    const lost = walker.body.mode === 'lost'
    if (this.working.on === null) {
      this.view.step(this.out ? clamp(walker.body.x * (lost ? LOOK.lost : LOOK.follow), -LOOK.most, LOOK.most) : 0, dt)
    }
    this.work(dt)
    perils.step(dt, this.out)
    this.loose(dt)
    if (this.out) {
      this.foot(dt)
    }
  }

  private work(dt: number): void {
    const { torch, working, pointer, ports: { input } } = this
    const wx = input.down(...KEYS.right) - input.down(...KEYS.left)
    const wy = input.down(...KEYS.astern) - input.down(...KEYS.ahead)
    working.step(dt, { ...pointer, held: input.held || input.grips, walks: input.mouse, key: input.down(KEYS.tool[0]) === 1, wx, wy })
    this.answerers.step(dt)
    torch.step(dt)
  }

  private loose(dt: number): void {
    const { pieces, walker, ports, rock } = this
    const got = pieces.step(dt, this.out ? walker.body : null)
    if (got !== null) {
      this.tows.push(got.lode)
      this.carry.take(got.is, got.x, got.y, got.turn)
      ports.did('take')
    }
    for (const p of pieces.gone(-this.h / 2 - UNDER, this.w / 2 + LOOK.most)) {
      ports.strays(rock, p)
    }
  }

  private nudged(way: number): void {
    this.pieces.push(way * PASSER.aside)
    if (this.perils.clings) {
      this.ports.did('cling')
    }
  }

  private freed(lode: Lode, whole: boolean): void {
    const { rock, ports, pieces, walker, perils } = this
    pieces.kick(lode, whole, lode.x < walker.body.x ? -1 : 1)
    walker.renew(...hollow(rock, lode))
    ports.freed(rock, lode)
    ports.did('melt')
    perils.knock()
  }

  private foot(dt: number): void {
    const grips = this.grip.presses()
    const { walker, hands, fetcher, carry, working, perils, ports, rock, tows } = this
    const { errand } = this
    if (!fetcher.has && working.begin(ports.input, this.pointer, errand === 'ship' ? null : errand, this.atHand, grips)) {
      this.errand = null
    }
    perils.clings = working.on !== null
    if (fetcher.has) {
      working.quench()
      hands.pull = null
      walker.right(dt)
    } else if (working.on !== null) {
      walker.step(dt, still())
    } else {
      this.move(dt)
    }
    const to = fetcher.to(walker, false)
    if (fetcher.step(dt, walker.body, walker.lostS, to, false)) {
      walker.put(to.x, to.y)
      walker.turn = 0
    }
    const feat = this.feats.step(walker)
    if (feat !== null) {
      ports.did(feat)
    }
    const { x, y } = walker.middle
    const load = carry.step(dt, x, y)
    if (load !== null) {
      ports.did('stow')
      ports.gives(rock, load, tows.shift() as Lode)
    }
  }

  private move(dt: number): void {
    const { hands, walker, perils } = this
    const asked = hands.read(dt, this.pointer, walker)
    if (this.sent) {
      asked.side = 0
    }
    const low = walker.body.mode === 'stand' && asked.up < 0
    perils.clings = low || (hands.pull !== null && walker.body.mode !== 'air')
    this.act(asked.side !== 0 || asked.spring || asked.drawn !== null)
    if (!this.out) {
      return
    }
    if (this.cord.haul(dt, this.ports.input, this.pointer)) {
      this.ports.did('haul')
    }
    walker.step(dt, low ? still() : asked)
    if (low) {
      walker.crouch = 1
    }
  }

  /* The lump or the loose hook nearest to him. */
  nearest(far: number): Target | null {
    const { seam, perils: { tethers }, rock, walker: { middle: m } } = this
    const { bad, state } = tethers
    const hook = state === 'sits' ? far : Math.abs(bad.x - m.x)
    let [best, least]: [Lode | null, number] = [null, Math.min(far, hook)]
    for (const l of rock.lodes) {
      const off = l.there && !l.buried ? Math.hypot(l.x - m.x, l.y - m.y) : Infinity
      if (off < least) {
        least = off
        best = l
      }
    }
    return best !== null ? seam.answer(best) : hook < far ? tethers.answer(bad) : null
  }

  /* The hook that slips, if he can reach it: that comes before going in. */
  get slips(): Target | null {
    const { perils: { tethers }, working } = this
    const hook = tethers.state === 'sits' ? null : tethers.answer(tethers.bad)
    return hook !== null && working.near(hook) ? hook : null
  }

  /* What the key is for where he stands, unless it takes him in: what the pointer is on while that leads, else the nearest. */
  private get atHand(): Target | null {
    const { ports: { input }, working } = this
    const on = input.leads ? (working.at(this.pointer)?.target ?? null) : null
    if (on !== null && working.near(on)) {
      return on
    }
    return this.slips ?? (this.byShip ? null : this.nearest(CUES.near))
  }

  /* The ground under a place, and past its ends none. */
  under(x: number): number {
    const y = this.ground.roofAt(x)
    return Number.isNaN(y) ? Infinity : y
  }

  atShip({ x, y }: Spot): boolean {
    const { dock } = this.ground.plan
    return Math.abs(x - dock.x) < 24 && Math.abs(y - dock.y) < 46
  }

  /* The button that sent him to a thing is still down: he goes there, and not after the pointer. */
  private get sent(): boolean {
    const { errand, ports: { input } } = this
    return errand !== null && errand !== 'ship' && input.held && input.down(...KEYS.left) + input.down(...KEYS.right) === 0
  }

  get byShip(): boolean {
    const m = this.walker.middle
    const { dock } = this.ground.plan
    return Math.abs(m.x - dock.x) < ARM.ship + BOARDS.beside && Math.abs(m.y - dock.y - STAND.up) < BOARDS.high && this.walker.body.mode !== 'lost'
  }

  private act(moved: boolean): void {
    const { input } = this.ports
    const { clicked } = this.hands
    if (moved) {
      this.errand = null
    }
    if (clicked !== null) {
      this.point(clicked)
    }
    if (this.byShip && (this.errand === 'ship' || input.took(KEYS.hand[0]))) {
      this.errand = null
      this.walker.stop()
      this.board()
    }
  }

  private point(to: Spot): void {
    const { rock, walker, ground: { plan: { dock } } } = this
    const thing = this.working.at(to)?.target ?? null
    const ship = thing === null && this.atShip(to)
    this.errand = thing ?? (ship ? 'ship' : null)
    const goal = standOn(rock, thing?.stand.col ?? (ship ? dock.x + STAND.out - 8 : to.x))
    walker.go(goal.x, goal.y)
  }

  /* What he tows goes into her first; with free hands he goes in himself. */
  private board(): void {
    if (this.carry.set()) {
      return
    }
    this.ports.did('aboard')
    this.out = false
    this.working.quench()
    this.ports.done()
  }

  paint(s: Screen): void {
    const { ports } = this
    const { x, y } = this.at
    ports.sky(s.w, s.h, Math.round(this.h / 2) + UNDER).paint(s, Math.round(s.w / 2), y, this.turned)
    paintRock(s, x, y, this, ports)
  }

  pointerOn(s: Screen): void {
    this.grip.paint(s)
  }
}
