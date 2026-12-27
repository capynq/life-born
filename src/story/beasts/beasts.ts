import type { Screen } from '../base/screen'
import type { Puffs } from '../land/craft/puffs'
import type { Wreck } from '../hands/yard/yard'
import type { Item } from '../hands/things/load'
import type { Cell, Here, Standing } from '../land/here'
import type { Ground } from '../land/ground/ground'
import { FORE } from '../land/ground/ground.constants'
import type { Tracks } from '../land/view/tracks'
import { apart, ringSearch } from '../village/lay/lie'
import type { Company } from './company'
import type { Beast } from './herd/beast'
import { isOff, isPasture, stands, sunkIn, type Land } from './herd/footing'
import type { Threat } from './herd/fright'
import type { Herd } from './herd/herd'
import { AFAR, DUST, FOOTING, PACE_MOST, RIMS, SMOOTH, USED, WARY, WINS } from './herd/herd.constants'
import { carry, roots, trailsOf } from './herd/moved'
import { herdsOn, seekHerds } from './herd/place'
import { Trails } from './herd/trail'
import { Wilds } from './herd/wilds'
import { glowBeast, paintBeast, turnsOf } from './paint/paintBeast'
import { SEEN } from './paint/paint.constants'
import { isFood } from './tools/feeding'

/* The middle of what a ground has that the one before had not. */
const ahead = ({ w, h }: Ground, by: Cell): Cell => ({ col: by.col === 0 ? w / 2 : by.col > 0 ? w - by.col / 2 : -by.col / 2, row: by.row === 0 ? h / 2 : by.row > 0 ? h - by.row / 2 : -by.row / 2 })

/* The beasts of the ground he is on. */
export class Beasts {
  herds: Herd[] = []
  /* Others that go about here and are of no herd: whoever leads them steps them, and they are seen as all beasts are. */
  strays: readonly Beast[] = []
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
  /* He and his ship: they go where they go. */
  private live: readonly (Cell | null)[] = []
  private readonly wilds = new Wilds()
  /* Those of a ground she has just come to are looked for, and those that were found and nobody has told yet what he did to them. */
  private seek: ReturnType<typeof seekHerds> | null = null
  readonly came: Herd[] = []
  /* Whether life was on this ground when it was last looked at. */
  private bore = false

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
    this.bore = this.here.ground?.bears === true
    this.trails.clear()
    this.leave()
    this.wilds.comes(spot)
    this.herds = herdsOn(this.landOf(about), { col: about.col, row: about.row }, world, spot)
    this.stand(this.herds)
  }

  private stand(herds: readonly Herd[]): void {
    herds.flatMap((k) => k.all).forEach((k) => {
      k.high = this.here.height(k.col, k.row)
    })
  }

  /* She flies on to the ground that lies `by` from the one before: every herd stays where it is on its world and at what it is at. */
  crossed(spot: number, by: Cell): void {
    const { wilds, trails, here: { ground } } = this
    this.spot = spot
    this.last = null
    this.seek = null
    this.bore = ground?.bears === true
    if (ground === null || !this.bore) {
      this.leave()
      return
    }
    const land = this.landOf(null)
    this.land = land
    this.herds.forEach((k) => carry(k, by, this.live))
    this.herds = wilds.parts(this.herds, spot)
    trails.carry(new Set(this.herds.flatMap(trailsOf)))
    this.herds.forEach((k) => roots(k, land))
    this.seek = !wilds.comes(spot) || this.herds.length >= RIMS.most ? null : seekHerds(land, ahead(ground, by), this.world, spot, { free: (at) => wilds.isNew(spot, at), others: this.herds })
  }

  /* Whoever lives on the ground she has come to, before it is in the picture. */
  private seeks(): void {
    const { seek } = this
    for (let k = 0; k < RIMS.rounds && seek !== null; k++) {
      const { done, value } = seek.next()
      if (done === true) {
        this.seek = null
        this.stand(value)
        this.herds.push(...value)
        this.came.push(...value)
        return
      }
    }
  }

  private landOf(ship: Cell | null): Land {
    return { here: this.here, ship, wreck: this.wreck() }
  }

  /* The same ground made anew: they stay where they are, but for those whose place is gone. After a sleep that brought life there are some, after one that ended it none. */
  rebuilt(ship: Cell): void {
    if (!this.bore || this.here.ground?.bears !== true) {
      this.arrive(this.world, this.spot, ship)
      return
    }
    const land = this.landOf(ship)
    this.trails.clear()
    for (const herd of this.herds) {
      for (const who of herd.beasts) {
        const at = stands(land, who) || isOff(land, who) ? null : ringSearch(who, 3, FOOTING.refuge, (c) => isPasture(land, c))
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
    this.came.length = 0
    this.seek = null
    this.wilds.clear()
  }

  step(dt: number, company: Company): void {
    this.t += dt
    const land = this.landOf(company.aloft ? null : company.ship)
    this.land = land
    this.pilot = company.pilot
    this.live = [company.pilot, company.ship]
    this.bears = company.bears ?? null
    this.paces(dt, company.pilot)
    this.seeks()
    this.strays.filter((k) => !isOff(land, k)).forEach((k) => this.stood(k, dt, false))
    if (this.herds.length === 0) {
      return
    }
    this.trails.step(land)
    const threats = this.threats(company)
    const { ridden } = this
    const others = threats.filter((k) => k.him !== true)
    for (const herd of this.herds) {
      if (herd.beasts.every((k) => isOff(land, k))) {
        continue
      }
      const far = this.isFar(herd)
      herd.step(dt, land, herd === ridden ? others : threats, this.trails)
      for (const who of herd.all.filter((k) => !isOff(land, k))) {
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

  private threats({ pilot, ship, aloft, fires, torch, foes }: Company): Threat[] {
    const { bears, speed } = this
    const much = this.ridden !== null ? WINS.rides : bears !== null && isFood(bears) && speed < USED.still ? WINS.food : 1
    return [
      ...(pilot === null ? [] : [{ at: pilot, speed: this.speed, much, way: this.way, him: true as const }]),
      ...(pilot !== null && torch === true ? [{ at: pilot, speed: 10, much: WARY.torch }] : []),
      ...(aloft ? [{ at: ship, speed: 10, much: WARY.ship }] : []),
      ...fires.map((at) => ({ at, speed: 10, much: WARY.fire / WARY.flees })),
      ...(foes ?? []),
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
    /* One that stands in the water stirs it too, or it would seem to float. */
    const stirs = Math.max(who.pose.going, wet > 0 ? DUST.still : 0)
    who.dust += dt * stirs
    if (far || stirs < 0.4 || who.dust < (wet > 0 ? DUST.ring : DUST.every)) {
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
    const seen = [...this.all, ...this.strays].filter((who) => {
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
