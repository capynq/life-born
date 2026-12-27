import type { Load } from '../hands/things/load'
import { DOOR_S } from '../land/land.constants'
import { nearestFirm } from '../land/footing'
import type { Cell } from '../land/here'
import type { LandScene } from '../land/landScene'
import { lets } from '../rod/felled'
import { apart } from '../village/lay/lie'
import type { Person } from '../village/folk/person'
import { Care } from './care'
import { Falling } from './fall'
import { DOWN, FIRE, LEAKS } from './hurt.constants'

/* Him, hurt on a ground: what does him good there, what leaks out of a torn sleeve, and how he goes down and wakes. Where he is taken is said here and nowhere else. */
export class Ashore {
  readonly care: Care
  readonly falling: Falling
  private leaks = 0
  /* What he bore as he went down. */
  private bore: (Cell & { kind: Load }) | null = null
  /* Who bends over him, and for how long still. */
  private readonly tends: { who: Person | null; s: number } = { who: null, s: 0 }

  constructor(private readonly land: LandScene) {
    const { works, afoot: { pilot }, villages: { folk } } = land
    pilot.hurts = works.bench.needs.hurts
    pilot.hurts.calm = land.ports.calm
    this.care = new Care({ hands: works.hands, homes: () => works.homes, folk: () => folk.all, tends: (who, s) => Object.assign(this.tends, { who, s }) })
    works.hands.mends = this.care.deed
    this.falling = new Falling({ lies: () => this.lies(), wakes: () => this.wakes() })
  }

  /* It still lies there, for him to fetch. */
  get dropped(): (Cell & { kind: Load }) | null {
    const { bore, land: { works: { bench: { yard } } } } = this
    return yard.things.find((k) => k === bore && k.air === null) ?? null
  }

  /* No way leads there. */
  leaves(): void {
    this.bore = null
  }

  /* One step of time on foot; true while he lies there. */
  step(dt: number): boolean {
    const { works: { hands }, afoot: { pilot, springs }, dealings: { riding } } = this.land
    const { hurts } = hands.bench.needs
    this.tends.s = Math.max(0, this.tends.s - dt)
    if (hurts.down && !this.falling.on) {
      if (riding.who !== null) {
        riding.who.led = null
      } else if (!pilot.aloft && pilot.climb === 0 && !springs.away) {
        this.begins()
      }
    }
    this.breathes(dt, hurts.marks.sleeve)
    if (!this.falling.step(dt)) {
      return false
    }
    hands.ride(dt)
    /* The scene lets the light in again with every step. */
    this.land.dark = Math.max(this.land.dark, this.falling.dark + dt / DOOR_S)
    return true
  }

  /* One who tends to him comes to him, looks at him and does nothing else. */
  readonly minds = (dt: number, who: Person): boolean => {
    if (this.tends.who !== who || this.tends.s <= 0) {
      return false
    }
    const { afoot: { pilot }, here, ship } = this.land
    const at = { col: pilot.col + (who.col < pilot.col ? -FIRE.beside : FIRE.beside), row: pilot.row - 1 }
    if (apart(who, at) > FIRE.close && !who.go(dt, at, FIRE.hurries, here, ship)) {
      return true
    }
    who.halt(dt)
    who.turn(pilot.col - who.col, pilot.row - who.row)
    who.waves = false
    return true
  }

  /* What he bore stays where he fell; the blow itself may have knocked it out of his arms. */
  private begins(): void {
    const { hands, line } = this.land.works
    this.bore = lets(hands) ?? hands.fell
    line.clear()
    this.falling.begin()
  }

  private lies(): void {
    const { pilot } = this.land.afoot
    pilot.stop()
    pilot.goal = null
    pilot.down = DOWN.wakes
    pilot.heave = 0
  }

  /* At the nearest fire, or aboard her where she is nearer. */
  private wakes(): void {
    const { works, afoot, lands, ship, spread, board, ports } = this.land
    const { pilot, door } = afoot
    works.bench.needs.hurts.mend()
    const [fire] = works.homes.map((k) => k.hearth).filter((k) => apart(k, pilot) < apart(door, pilot)).sort((a, b) => apart(a, pilot) - apart(b, pilot))
    if (fire !== undefined) {
      this.byFire(fire)
      return
    }
    afoot.out(null, door)
    this.land.phase = 'aboard'
    this.land.wait = 0
    lands.board(spread.patches[0] ?? ship)
    ports.input.forget()
    board.enter()
  }

  private byFire(fire: Cell): void {
    const { works, afoot, camera, here } = this.land
    const at = nearestFirm(here, { col: fire.col + FIRE.side, row: fire.row + FIRE.below })
    afoot.out(null, at)
    afoot.pilot.down = DOWN.wakes
    camera.put(at)
    const who = this.care.near(fire)
    if (who !== undefined && !works.blocked(at.col + FIRE.beside, at.row)) {
      who.put({ col: at.col + FIRE.beside, row: at.row - 1 })
      this.tends.who = who
      this.tends.s = FIRE.tends
    }
  }

  /* A little of his air, seen as it goes. */
  private breathes(dt: number, much: number): void {
    this.leaks = much > 0 ? this.leaks + dt : 0
    if (this.leaks < LEAKS.every) {
      return
    }
    this.leaks = 0
    const { afoot: { pilot }, here, puffs } = this.land
    const side = pilot.face === 'back' ? 1 : -1
    puffs.add({ x: pilot.col + side * LEAKS.out, y: pilot.row, z: LEAKS.up + pilot.climb, vx: side * 9, vy: 0, vz: 7, life: 0.9, r: 0.8, grow: 2.2, c: LEAKS.ink, a: 0.5 + 0.3 * much, on: here.height(pilot.col, pilot.row) })
  }
}
