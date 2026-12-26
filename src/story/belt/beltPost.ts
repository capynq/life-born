import { clamp, turnTo, type RGB } from '../base/math'
import { Dissolve } from '../base/dissolve'
import type { Screen } from '../base/screen'
import { RESTING } from '../flight/pilot'
import { BESIDE } from '../flight/ship.constants'
import type { Input } from '../flight/input'
import { KEYS } from '../flight/keys.constants'
import { Leave } from '../flight/leave'
import { fromShip } from '../gear/aboard'
import type { Gear } from '../gear/gear'
import type { Act, Cue, Place } from '../hints/cue'
import { paintLeave } from '../hints/paintHints'
import type { FlightScene } from '../play/flightScene'
import { starInk } from '../sky/starInk'
import { MAKES_MS } from '../station/view/view.constants'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import { KNOCK, MASTERS, OVER_S, OWN, STAND, UNDER } from './belt.constants'
import { SHIP } from '../land/land.constants'
import { familyOf, makeRoom, mend, type Great } from './family'
import { Greats } from './greats'
import type { Spot } from './look/lodeLine'
import { worthOf, type BeltBook } from './kept'
import { TurningSky } from './look/turningSky'
import { Mooring } from './mooring'
import { paintWon } from './rock/paintRock'
import { rockCues } from './rock/rockCues'
import { RockScene } from './rock/rockScene'
import { Strays } from './strays'
import { paintThrow } from './throw'

export interface BeltPorts {
  scene: FlightScene
  input: Input
  calm: boolean
  gear: Gear
  /* What is kept of the belts. */
  book: BeltBook
  did(act: Act): void
}

/* The belt between the worlds: its great rocks as she flies among them, how she hangs on one, and the pilot out there. */
export class BeltPost {
  readonly mooring: Mooring
  readonly strays = new Strays()
  private readonly leave = new Leave()
  /* The rock she hangs on, while she does. */
  rock: RockScene | null = null
  private readonly greats: Greats
  /* Her hooks are out so long. */
  private outS = 0
  private heaven = new TurningSky()
  private made: Generator<void> | null = null
  private readonly star: RGB
  /* The picture before the one that turns, and before the one that does not. */
  private readonly fade = new Dissolve()
  private turns = false
  private fadeS = 0

  /* None where the star has no belt between its worlds. */
  static at(ports: BeltPorts): BeltPost | null {
    const family = familyOf(ports.scene.flight.system)
    return family.length === 0 ? null : new BeltPost(ports, family)
  }

  private constructor(private readonly ports: BeltPorts, family: readonly Great[]) {
    const { scene } = ports
    const { flight } = scene
    this.star = starInk(flight.system.facts.mass / GAME_MASS_PER_SUN)
    this.mooring = new Mooring(family, (x, y, force) => this.struck(x, y, force))
    this.mooring.move(flight.t)
    ports.book.open(flight.system.facts.sysId, family)
    this.greats = new Greats(family, this.star)
    makeRoom(family, flight.rocks)
    flight.system.anchors.push(this.mooring)
    scene.beside.push(this)
  }

  get out(): boolean {
    return this.rock?.out === true
  }

  /* She is at a rock, and her keys mean other things. */
  get busy(): boolean {
    return this.mooring.state !== 'free'
  }

  /* The picture is the belt's own now. */
  get shows(): boolean {
    const { lens } = this.ports.scene.flight
    return (this.rock !== null && lens.all === 0) || this.fadeS > 0
  }

  get place(): Place | null {
    return this.out ? 'hull' : this.mooring.state === 'held' ? 'held' : null
  }

  cues(): readonly Cue[] {
    const { rock } = this
    if (rock === null) {
      return []
    }
    if (rock.out) {
      return rockCues(rock)
    }
    const { dock } = rock.ground.plan
    return [{ act: 'out', x: rock.at.x + dock.x + STAND.out, y: rock.at.y + dock.y + 24, hang: rock.at.y + dock.y + 24 }]
  }

  /* Out on a rock he is seen from one place only, and the wheel does nothing. */
  turn(): boolean {
    return this.out
  }

  home(): void {
    this.ports.scene.flight.whole.home()
  }

  /* Whatever she does, before she is stepped. */
  mind(dt: number): void {
    const { mooring, ports: { scene, input } } = this
    this.fadeS = Math.max(0, this.fadeS - dt)
    this.gather(dt)
    this.outS += dt
    if (mooring.state === 'free' && !this.throws(dt)) {
      this.leave.away()
      return
    }
    scene.lift(dt, 1)
    scene.flight.pilot.goal = null
    scene.hands = RESTING
    if (mooring.state === 'drawn') {
      input.forget()
      return
    }
    this.rock ??= this.hung()
    this.rock.step(dt)
    const { whole } = scene.flight
    if (input.took(KEYS.hand[0]) || (input.clicked && !whole.open && this.pointed(this.rock))) {
      if (whole.away) {
        input.click()
        whole.home()
        return
      }
      this.rock.begin()
      this.ports.did('out')
      this.leave.away()
      return
    } else if (this.leave.step(dt, input)) {
      this.letGo(this.rock)
      scene.hands = input
    } else {
      /* One that misses is no way off. */
      input.click()
    }
    this.leave.refuse(dt, input)
  }

  /* What still flies there is in its seam again, uncut, unless a part of that lump is hers: then the rest of it is out in space. */
  private letGo({ rock, pieces }: RockScene): void {
    const { mooring, greats, strays, ports: { book } } = this
    for (const p of pieces.all) {
      if (book.took(rock, p.lode)) {
        strays.add(rock, p)
      }
    }
    for (const l of rock.lodes) {
      if (!l.there && !book.took(rock, l)) {
        mend(rock, l)
        greats.turned(rock, l)
      }
    }
    mooring.loose()
    this.rock = null
    this.fadeS = this.ports.scene.flight.lens.all === 0 ? OVER_S : 0
  }

  /* Her hooks at the rock beside her. True when they hold. */
  private throws(dt: number): boolean {
    const { gear, scene: { flight: { ship } } } = this.ports
    const { x, y } = ship
    this.mooring.see(ship)
    const held = fromShip(gear, 'belly', (force, _, reach) => this.mooring.aim(force, x, y, reach), { col: x, row: y }, dt)
    if (held) {
      this.outS = 0
    }
    return held
  }

  /* The sky that turns is made while the hooks draw her in, or at once if it has to be. One made before there is a sky to take it from would stay black. */
  private sky(w: number, h: number, y: number, now: boolean): TurningSky {
    const half = TurningSky.reach(w, h, y)
    const { wide } = this.ports.scene
    if (wide === null) {
      return this.heaven
    }
    if (!this.heaven.fits(half) || this.made !== null) {
      this.made ??= this.heaven.making(half, (s) => wide(s, y - Math.round(h / 2)))
      while (this.made.next().done !== true) {
        if (!now) {
          return this.heaven
        }
      }
      this.made = null
    }
    return this.heaven
  }

  private hung(): RockScene {
    const { greats, strays, mooring: { by, family }, ports: { scene, input, calm, did, gear, book } } = this
    return new RockScene({
      input, calm, did, gear, other: family[(family.indexOf(by) + 1) % family.length], set: book.holds(by), star: this.star,
      sky: (w, h, y) => this.sky(w, h, y, true),
      relief: (g) => greats.relief(g), inks: (g) => greats.inks(g), hue: (g) => greats.hue(g),
      small: (g) => greats.small(g),
      ship: (s, x, y, light, night, lean) => {
        paintWon(s, x, y, book.ore)
        scene.lying(s, x, y, { light, night, lean })
      },
      freed: (g, l) => greats.turned(g, l),
      bared: (g) => {
        book.of(g).fell = true
        return greats.bared(g)
      },
      fast: () => { book.of(by).set = true },
      strays: (g, p) => {
        book.take(g, p.lode)
        strays.add(g, p)
      },
      gives: (g, load, lode) => {
        book.take(g, lode)
        book.ore += worthOf(load)
      },
      done: () => input.forget(),
    }, by, Math.atan2(-by.y, -by.x))
  }

  private pointed({ at, ground: { plan: { dock } } }: RockScene): boolean {
    const { mx, my } = this.ports.input
    return Math.hypot(mx - at.x - dock.x, my - at.y - dock.y) < BESIDE / 2
  }

  private gather(dt: number): void {
    const { flight } = this.ports.scene
    this.strays.step(dt, flight.ship, (load) => {
      this.ports.book.ore += worthOf(load)
      this.ports.did('take')
    }, (x, y, { vx, vy }) => flight.trail.scatter(x, y, vx, vy, 14))
  }

  private struck(x: number, y: number, force: number): void {
    const { flight } = this.ports.scene
    const { ship, needs, trail } = flight
    trail.scatter(x, y, ship.vx * 0.5, ship.vy * 0.5, Math.min(12, Math.floor(force / 9)))
    if (force > KNOCK.hurts) {
      const at = turnTo(ship.heading, Math.atan2(y - ship.y, x - ship.x))
      needs.blow(at, Math.min(0.3, ((force - KNOCK.hurts) * KNOCK.heavy) / 300))
      ship.turn -= Math.sign(at) * Math.min(3, force / 40)
    }
  }

  /* He is out there. */
  step(dt: number): void {
    const { rock, ports: { scene } } = this
    const { needs, ship } = scene.flight
    scene.lift(dt, 0)
    needs.step(dt, 0, ship.field.near)
    this.fadeS = Math.max(0, this.fadeS - dt)
    rock?.step(dt)
  }

  fit(s: Screen): void {
    this.rock?.fit(s)
  }

  paint(s: Screen, nowS: number): void {
    const { rock, ports: { scene } } = this
    const turns = rock !== null
    if (turns !== this.turns) {
      this.turns = turns
      this.fade.take(s)
      this.fadeS = OVER_S
    }
    if (rock === null) {
      scene.paint(s, nowS)
    } else {
      this.greats.make(rock.rock, true, MAKES_MS)
      rock.fit(s)
      rock.paint(s)
      const { dock } = rock.ground.plan
      paintLeave(s, rock.at.x + dock.x, rock.at.y + dock.y, SHIP.len / 2, this.leave.share, this.leave.pulse)
      if (rock.out) {
        scene.sill(s)
        rock.pointerOn(s)
      } else {
        scene.inside(s)
      }
    }
    this.fade.over(s, clamp(this.fadeS / OVER_S))
  }

  /* Seen from the ship, before the worlds and behind her. */
  beside(s: Screen): void {
    const { mooring, greats, ports: { scene } } = this
    const { lens } = scene.flight
    greats.make(mooring.by, mooring.off < MASTERS.near, MAKES_MS)
    greats.paint(s, lens)
    this.strays.paint(s, lens)
    if (mooring.state === 'drawn') {
      paintThrow(s, this.outS, { x: scene.flight.lens.px, y: scene.flight.lens.py }, this.grips)
      this.sky(s.w, s.h, Math.round(s.h / 2) + UNDER, false)
    }
  }

  /* Where her hooks hold, in the picture. */
  private get grips(): readonly Spot[] {
    const { mooring: { by }, ports: { scene: { flight: { lens, ship } } } } = this
    const way = Math.atan2(ship.y - by.y, ship.x - by.x)
    return [-1, 1].map((side) => {
      const a = way + (side * STAND.hooks) / by.line.shape.r
      const far = by.line.reach(a - by.turn) / OWN
      return { x: lens.x(by.x + Math.cos(a) * far), y: lens.y(by.y + Math.sin(a) * far) }
    })
  }
}
