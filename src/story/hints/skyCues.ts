import { turnTo } from '../base/math'
import type { FlightScene } from '../play/flightScene'
import type { Finds } from '../hands/finds'
import type { World } from '../system/storySystem'
import { needyOf } from './near/about'
import { isWorth } from '../rounds/facts'
import { isGround, reached, reachOf } from '../touch/reach'
import type { Act, Cue, Place, Toward } from './cue'
import { SHEET } from './film/film.constants'
import { placeOf } from './film/reel'
import { Burns } from './near/burns'
import { Comes } from './near/comes'
import { NEEDY, PASSES, SKIM, SKY_CUE } from './hints.constants'
import { isScan } from './echo/holds'
import type { Body } from './near/clear'
import { Looked } from './looked'

interface SkyPorts {
  did(act: Act): void
  /* She can leap to other stars, so that it is worth looking out for them. */
  leaps(): boolean
  /* What stands at this star: while it is in her reach the hand's key is its own, told or not. */
  readonly post?: { readonly calls: { readonly lit: boolean } } | null
}

/* What can be done now while she flies, and what of it was done. */
export class SkyCues {
  private readonly looked = new Looked()
  private readonly coming = new Comes()
  private readonly burns: Burns
  private going = false
  /* Her nose is off what she is to go to, so that she has to be turned first. */
  private off = false
  /* The side the ringed world lay on when she last flew straight. */
  private side: Toward = 'd'
  private drew = false
  /* Seconds her engine burns since it last rested, by his own hand. */
  private burnt = 0
  /* Seconds she has drunk from a world of gas on her way over it. */
  private drunk = 0
  /* She was fast when his key began to brake her. */
  private brakes = false
  /* She flew toward the ringed world and has not been slow since. */
  private comes = false

  constructor(private readonly scene: FlightScene, private readonly finds: Finds, private readonly ports: SkyPorts, private readonly led: () => { x: number; y: number } | null = () => null) {
    this.burns = new Burns(scene.flight)
  }

  /* The world she hangs over. */
  private get near(): World | null {
    const { ship } = this.scene.flight
    const { world } = ship.field
    return world !== null && Math.hypot(ship.x - world.x, ship.y - world.y) < world.r * SKY_CUE.over ? world : null
  }

  /* The world she could be brought down on by a click. */
  private get under(): World | null {
    const w = reached(this.scene.flight, this.finds.lore, this.to)
    return w !== null && isGround(this.scene.flight.system, w) ? w : null
  }

  private get taken(): boolean {
    return this.ports.post?.calls.lit === true
  }

  /* The one that is ringed for his first landing. */
  private get to(): World | null {
    return this.scene.beacon?.to ?? null
  }

  /* Her fire burns, or she is brought somewhere. */
  get busy(): boolean {
    const { share, flight: { ship, pilot } } = this.scene
    return share < 1 || pilot.goal !== null || ship.main.x > SKY_CUE.idle
  }

  /* What she lacks badly, and the world that helps with it. */
  private get helps(): World | null {
    const { flight: { needs, ship }, voice } = this.scene
    return Math.min(needs.air, needs.fuel) < needyOf(this.finds.lore, needs) ? (voice?.marks.wanted(ship.x, ship.y) ?? null) : null
  }

  /* `offer`: a station she can go to. */
  placeBy(offer: Cue | null): Place {
    return this.scene.flight.whole.open ? 'whole' : offer !== null ? 'by' : this.under === null || this.taken ? 'fly' : 'over'
  }

  step(dt: number): void {
    const { scout, flight } = this.scene
    if (scout !== null && this.looked.told(scout.ray)) {
      this.ports.did('scan')
    }
    const going = flight.pilot.goal !== null
    const burnt = going || flight.ship.main.x <= SKY_CUE.idle ? 0 : this.burnt + dt
    /* On his way to the ringed world he has to come nearer: who flies in a ring has not learned it. */
    const near = this.coming.step(dt, going ? null : this.to, flight.ship, burnt > 0)
    if ((going && !this.going) || near || (this.to === null && burnt >= SKY_CUE.flown && this.burnt < SKY_CUE.flown)) {
      this.ports.did('go')
    }
    this.going = going
    this.burnt = burnt
    /* His first way is short: he learns to fly on it. */
    if (this.burns.step(dt, this.to === null ? (this.scene.beacon?.whither ?? null) : null)) {
      this.ports.did('burn')
    }
    this.drink(dt)
    this.slowed()
    const { open } = flight.whole
    if (open && !this.drew) {
      this.ports.did('whole')
    }
    this.drew = open
  }

  /* On his way to his first ground he braked her himself. */
  private slowed(): void {
    const { ship, pilot } = this.scene.flight
    const his = this.to !== null && pilot.goal === null && ship.retro.x > PASSES.pressed
    this.brakes = his && (this.brakes || ship.speed > PASSES.fast)
    const { to } = this
    this.comes = to !== null && ship.speed > PASSES.slow && (this.comes || (to.x - ship.x) * (ship.vx - to.vx) + (to.y - ship.y) * (ship.vy - to.vy) > 0)
    if (this.brakes && ship.speed < PASSES.slow) {
      this.brakes = false
      this.ports.did('brake')
    }
  }

  private drink(dt: number): void {
    const { ship } = this.scene.flight
    if ((this.near?.gas ?? 0) === 0 || !ship.field.over || ship.speed < SKIM.fast) {
      return
    }
    this.drunk += dt
    if (this.drunk >= SKIM.s) {
      this.drunk = 0
      this.ports.did('skim')
    }
  }

  /* What the hand's key does comes first: the station that is ringed, or else the ground under her. All of it keeps clear of a `card` that stands there. */
  cues(offer: Cue | null = null, card: Body | null = null): readonly Cue[] {
    const { scout, share, flight } = this.scene
    if (share >= 1 && flight.whole.open) {
      return [this.burns.cue(this.finds.lore.times('burn'))].filter((k) => k !== null)
    }
    if (share < 1 || scout === null || scout.ray.up.x > 0.1) {
      return []
    }
    const deed = offer ?? this.land()
    return [deed, this.brake(), this.burns.cue(this.finds.lore.times('burn')), this.scan(), this.skim(), this.go(), this.whole(), this.map()].filter((k) => k !== null).map((k) => this.clear(card === null ? k : { ...k, clear: [card] }))
  }

  holds(code: string): Cue | null {
    const { scout, share, flight: { lens } } = this.scene
    return isScan(code) && scout !== null && share >= 1 ? { act: 'scan', x: lens.px, y: lens.py - SKY_CUE.self } : null
  }

  /* Its moving picture leaves her free: over the place it is about, else under it, else beside her. */
  private clear(cue: Cue): Cue {
    const { lens, size } = this.scene.flight
    const { px, py } = lens
    const r = size / 2 + SKY_CUE.free
    const covers = (k: Cue): boolean => {
      const at = placeOf(lens, k)
      return at.x < px + r && at.x + SHEET.w > px - r && at.y < py + r && at.y + SHEET.h > py - r
    }
    const side = cue.x < px ? -1 : 1
    const beside = (way: number): Cue => ({ ...cue, x: px + way * (SHEET.w / 2 + r + 1), to: { x: cue.x, y: cue.y } })
    return [cue, { ...cue, hang: cue.y }, beside(side), beside(-side)].find((k) => !covers(k)) ?? cue
  }

  /* Over herself: it is about all that is round her. */
  private whole(): Cue | null {
    const { lens, ship } = this.scene.flight
    return ship.main.x < SKY_CUE.idle ? { act: 'whole', x: lens.px, y: lens.py - SKY_CUE.self } : null
  }

  /* Over the star map's button, which tells its own key while it is pointed at. */
  private map(): Cue | null {
    const { flight: { ship }, dash: { chart } } = this.scene
    return this.ports.leaps() && ship.main.x < SKY_CUE.idle && !chart.over ? { act: 'map', x: chart.at.x, y: chart.at.y - SKY_CUE.button } : null
  }

  /* The nearest world in reach that is worth a look and has had none. */
  private scan(): Cue | null {
    const { lens, ship, system } = this.scene.flight
    const reach = lens.h * (this.scene.scout?.share ?? 0)
    let best = reach
    let out: World | null = null
    for (const w of system.worlds) {
      const d = (Math.hypot(w.x - ship.x, w.y - ship.y) - w.r) * lens.z
      if (d < best && lens.x(w.x) > 0 && lens.x(w.x) < lens.w && !this.finds.scanned(system.facts.planets[w.planet].slot, w.moon) && isWorth(w)) {
        best = d
        out = w
      }
    }
    return out === null ? null : { act: 'scan', film: 'sweep', ...this.top(out) }
  }

  /* The top of a world, or as high on it as the picture lets one read. */
  private top(w: World): { x: number; y: number } {
    const { lens } = this.scene.flight
    return { x: lens.x(w.x), y: Math.max(lens.y(w.y) - w.r * lens.z, lens.py - lens.h * SKY_CUE.high) }
  }

  private land(): Cue | null {
    const { under: w, led } = this
    const at = led()
    return w === null || this.taken ? null : { act: 'land', need: w === this.to ? 'now' : this.helps === w ? 'soon' : undefined, ...(at === null ? this.onDisc(w) : { x: at.x, y: at.y - SKY_CUE.ring }) }
  }

  /* She is about to fly past the ringed world, or does already: told at that moment, whatever he does. */
  private brake(): Cue | null {
    const { flight: { ship, pilot, lens } } = this.scene
    const { finds: { lore }, to: w } = this
    if (w === null || w === this.under || pilot.goal !== null || lore.times('brake') >= PASSES.times) {
      return null
    }
    const [dx, dy] = [w.x - ship.x, w.y - ship.y]
    const [vx, vy] = [ship.vx - w.vx, ship.vy - w.vy]
    const v = Math.hypot(vx, vy)
    const d = Math.hypot(dx, dy)
    if (v < PASSES.fast || d > w.r * PASSES.from) {
      return null
    }
    /* Cells until she is nearest, half of those she is in reach for, and the seconds until then. */
    const ahead = (dx * vx + dy * vy) / v
    const half = Math.sqrt(Math.max(0, (w.r * reachOf(lore)) ** 2 - d * d + ahead * ahead))
    const passes = ahead < 0 ? this.comes : (ahead - half) / v < PASSES.soon && (half * 2) / v < PASSES.stays
    return passes ? { act: 'brake', need: 'now', x: lens.px, y: lens.py - SKY_CUE.self } : null
  }

  /* There is no ground under her, but there is something to drink. */
  private skim(): Cue | null {
    const w = this.near
    return w !== null && w.gas > 0 && this.scene.flight.needs.fuel < SKIM.full ? { act: 'skim', need: this.scene.flight.needs.fuel < NEEDY ? 'soon' : undefined, ...this.onDisc(w) } : null
  }

  /* On the disc, clear of herself. */
  private onDisc(w: World): { x: number; y: number } {
    const { lens } = this.scene.flight
    const dx = lens.x(w.x) - lens.px
    const dy = lens.y(w.y) - lens.py
    const d = Math.hypot(dx, dy)
    const r = w.r * lens.z
    const far = Math.max(SKY_CUE.clear, Math.min(d, r * 0.7), d - r * SKY_CUE.disc)
    return { x: lens.px + (d < 4 ? 0 : (dx / d) * far), y: lens.py + (d < 4 ? -far : (dy / d) * far) }
  }

  /* The one that is ringed, else the world that helps with what she lacks, else the nearest she is not at; or its light at the edge of the picture. The film turns her to the side it lies on, if her nose is off it; who flies in rings sees it whatever he holds. */
  private go(): Cue | null {
    const { ship, system, pilot, far, lens } = this.scene.flight
    const { astray } = this.coming
    if (pilot.goal !== null || this.under !== null || (ship.main.x > SKY_CUE.idle && !astray)) {
      return null
    }
    const w = this.to ?? this.scene.beacon?.world ?? this.scene.voice?.marks.wanted(ship.x, ship.y) ?? system.worlds.filter((k) => k !== ship.field.world && k.parent === null).sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y)).at(0)
    if (w === undefined) {
      return null
    }
    const light = far.of(w)
    const turn = turnTo(ship.heading, Math.atan2(w.y - ship.y, w.x - ship.x))
    if (Math.abs(ship.turn) < SKY_CUE.straight) {
      this.side = turn < 0 ? 'a' : 'd'
    }
    /* Stopped on the course she needs only W. */
    this.off = Math.abs(turn) > (this.off && !pilot.turns.stands ? SKY_CUE.right : SKY_CUE.wrong)
    const cue: Pick<Cue, 'act' | 'toward' | 'film'> = this.off ? { act: 'go', toward: this.side } : { act: 'go', film: 'ahead' }
    /* While she turns and turns it stands by her, and does not go round with the world. It is no danger: the thought he calls for goes before it. */
    if (astray) {
      return { ...cue, need: 'now', yields: true, x: lens.px, y: lens.py - SKY_CUE.self }
    }
    return { ...cue, need: this.helps === w ? 'soon' : undefined, ...(light === null ? this.top(w) : { x: light.x, y: light.y }) }
  }
}
