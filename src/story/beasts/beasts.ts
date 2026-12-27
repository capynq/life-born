import type { Screen } from '../base/screen'
import type { Puffs } from '../land/craft/puffs'
import type { Wreck } from '../hands/yard/yard'
import type { Item } from '../hands/things/load'
import type { Cell, Here, Standing } from '../land/here'
import { FORE } from '../land/ground/ground.constants'
import type { Tracks } from '../land/view/tracks'
import { apart, ringSearch } from '../village/lay/lie'
import type { Company } from './company'
import type { Beast } from './herd/beast'
import { isPasture, stands, sunkIn, type Land } from './herd/footing'
import type { Threat } from './herd/fright'
import type { Herd } from './herd/herd'
import { AFAR, DUST, FOOTING, PACE_MOST, SMOOTH, USED, WARY, WINS } from './herd/herd.constants'
import { herdsOn } from './herd/place'
import { Trails } from './herd/trail'
import { glowBeast, paintBeast, turnsOf } from './paint/paintBeast'
import { SEEN } from './paint/paint.constants'
import { isFood } from './tools/feeding'

/* The beasts of the ground he is on. */
export class Beasts {
  herds: Herd[] = []
  private world = 0
  private spot = 0
  private t = 0
  /* Where he was a frame ago, and how fast he goes, whatever moves him. */
  private last: Cell | null = null
  speed = 0
  private way = { x: 0, y: 0 }
  /* He, if he is on foot, and what is in his arms. */
  pilot: Cell | null = null
  bears: Item | null = null
  /* The old ship, where one lies there. */
  wreck: () => Wreck | null = () => null
  land: Land
  private readonly trails: Trails

  constructor(private readonly here: Here, private readonly puffs: Puffs, private readonly tracks: Tracks) {
    this.land = this.landOf(null)
    this.trails = new Trails(here)
  }

  get all(): Beast[] {
    return this.herds.flatMap((k) => k.all)
  }

  /* The herd whose beast he rides. */
  get ridden(): Herd | null {
    return this.herds.find((k) => k.leader !== null) ?? null
  }

  /* On a ground he comes to, down at `about`; `world` is the seed of what lives there. */
  arrive(world: number, spot: number, about: Cell): void {
    this.world = world
    this.spot = spot
    this.trails.clear()
    this.herds = herdsOn(this.landOf(about), { col: about.col, row: about.row }, world, spot)
    this.all.forEach((k) => {
      k.high = this.here.height(k.col, k.row)
    })
  }

  private landOf(ship: Cell | null): Land {
    return { here: this.here, ship, wreck: this.wreck() }
  }

  /* The same ground made anew: they stay where they are, but for those whose place is gone. After a sleep that brought life there are some, after one that ended it none. */
  rebuilt(ship: Cell): void {
    if (this.herds.length === 0 || this.here.ground?.bears !== true) {
      this.arrive(this.world, this.spot, ship)
      return
    }
    const land = this.landOf(ship)
    this.trails.clear()
    for (const herd of this.herds) {
      for (const who of herd.beasts) {
        const at = stands(land, who) ? null : ringSearch(who, 3, FOOTING.refuge, (c) => isPasture(land, c))
        if (at !== null) {
          who.col = at.col
          who.row = at.row
          who.high = this.here.height(at.col, at.row)
        }
      }
      herd.renews(land)
    }
    this.herds.forEach((k) => (k.lost.length = 0))
  }

  leave(): void {
    this.herds = []
  }

  step(dt: number, company: Company): void {
    this.t += dt
    const land = this.landOf(company.aloft ? null : company.ship)
    this.land = land
    this.pilot = company.pilot
    this.bears = company.bears ?? null
    this.paces(dt, company.pilot)
    if (this.herds.length === 0) {
      return
    }
    this.trails.step(land)
    const threats = this.threats(company)
    const { ridden } = this
    const others = threats.filter((k) => k.him !== true)
    for (const herd of this.herds) {
      const far = this.isFar(herd)
      herd.step(dt, land, herd === ridden ? others : threats, this.trails)
      for (const who of herd.all) {
        this.stood(who, dt, far)
      }
    }
  }

  private paces(dt: number, at: Cell | null): void {
    const now = at === null || this.last === null || dt <= 0 ? 0 : Math.min(PACE_MOST, apart(at, this.last) / dt)
    this.speed += (now - this.speed) * Math.min(1, dt * SMOOTH)
    if (at !== null && this.last !== null && now > USED.still) {
      this.way = { x: at.col - this.last.col, y: (at.row - this.last.row) / FORE }
    }
    this.last = at === null ? null : { col: at.col, row: at.row }
  }

  private threats({ pilot, ship, aloft, fires, torch }: Company): Threat[] {
    const { bears, speed } = this
    const much = this.ridden !== null ? WINS.rides : bears !== null && isFood(bears) && speed < USED.still ? WINS.food : 1
    return [
      ...(pilot === null ? [] : [{ at: pilot, speed: this.speed, much, way: this.way, him: true as const }]),
      ...(pilot !== null && torch === true ? [{ at: pilot, speed: 10, much: WARY.torch }] : []),
      ...(aloft ? [{ at: ship, speed: 10, much: WARY.ship }] : []),
      ...fires.map((at) => ({ at, speed: 10, much: WARY.fire / WARY.flees })),
    ]
  }

  private isFar(herd: Herd): boolean {
    const { cx, cy } = this.here.view
    const { col, row } = herd.middle()
    return Math.abs(col - cx) > AFAR.cols || Math.abs(row - cy) > AFAR.rows
  }

  /* Its feet on the ground or in the water, and what they stir up. */
  private stood(who: Beast, dt: number, far: boolean): void {
    const { here } = this
    const wet = here.wet(who.col, who.row)
    who.holds(dt, { high: here.height(who.col, who.row), sunk: sunkIn(wet, who.kind.built.leg * (who.young ? 0.6 : 1)) })
    who.dust += dt * who.pose.going
    if (far || who.pose.going < 0.4 || who.dust < (wet > 0 ? DUST.ring : DUST.every)) {
      return
    }
    who.dust = 0
    if (wet > 0) {
      this.tracks.ring(who.col, who.row)
    } else if (who.pose.run > 0.3) {
      const { c, a, life, r, grow } = { ...DUST, c: this.puffs.dust }
      const way = who.yaw + Math.PI
      this.puffs.add({ x: who.col + Math.cos(way) * 4, y: who.row + Math.sin(way) * 3, z: 0.6, vx: Math.cos(way) * 7, vy: Math.sin(way) * 5, vz: 5, life, r, grow, c, a: a * who.pose.run, on: who.high })
    }
  }

  /* `sleep`: how much of a sleep lies over the land; they go from it one after the other. */
  standing(p: Screen, sleep: number): Standing[] {
    const { here } = this
    const seen = this.all.filter((who) => {
      const x = here.x(who.col)
      const y = here.flat(who.row) - who.high * here.view.z
      return x > -SEEN.edge && x < p.w + SEEN.edge && y > -SEEN.edge && y < p.h + SEEN.below && ((who.id * 37) % 100) / 100 >= sleep
    })
    const turns = turnsOf(p, seen)
    return seen.map((who) => ({ row: who.row, paint: () => paintBeast(p, who, here, turns.has(who)) }))
  }

  /* What some of them have in their coats shines by itself. */
  glow(p: Screen, { share }: { readonly share: number }, dark: number): void {
    if (share > 0) {
      return
    }
    this.all.forEach((k) => glowBeast(p, k, this.here, this.t, dark))
  }

  nearest(at: Cell): Beast | null {
    return this.all.reduce<Beast | null>((best, k) => (best === null || apart(k, at) < apart(best, at) ? k : best), null)
  }
}
