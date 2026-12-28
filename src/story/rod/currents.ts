import { mix } from '../base/math'
import type { Screen } from '../base/screen'
import type { Herd } from '../beasts/herd/herd'
import { FRIGHT } from '../beasts/herd/herd.constants'
import type { Works } from '../hands/works'
import { shiftOf } from '../land/edge/spots'
import type { Cell, Standing } from '../land/here'
import { apart } from '../village/lay/lie'
import { Burns } from './answers/burns'
import { Metal } from './answers/metal'
import { blinks, paintBolts, paintFloods } from './paint/paintArcs'
import { brandLights, glowBrands, standingBrands } from './paint/paintBrands'
import { glowLamps, lampLights, standingLamps } from './paint/paintLamps'
import { paintStormOver, paintStormUnder } from './paint/paintStorm'
import type { Lifts } from '../land/view/sky/starless'
import { CHARGE, LEAPS, ROD } from './rod.constants'
import { beyond, moved } from './moved'
import { CloudShade } from './paint/dimmed'
import { Storm } from './storm/storm'
import { hasStorm, lampsOf, siteOf, type Lamp } from './storm/site'
import { CLOUD, SITE } from './storm/storm.constants'

export interface CurrentPorts {
  works: Works
  calm: boolean
  herds(): readonly Herd[]
  /* A star shines on this ground now. */
  sunny(): boolean
}

/* All that a spark finds on a ground, and the storm some of them have: iron and dead lamps, dry wood, water. */
export class Currents {
  readonly metal: Metal
  readonly burns: Burns
  lamps: Lamp[] = []
  /* That of this ground, and those she has flown on from and still sees. */
  storms: Storm[] = []
  /* Those of this world she is far from now, by their ground, each with its lamps as they stand there, and since when. */
  private readonly away = new Map<number, { storm: Storm; lamps: Lamp[]; since: number }>()
  private readonly dims = new CloudShade()
  t = 0

  constructor(readonly ports: CurrentPorts) {
    const { works, calm } = ports
    const { bench, hands: { answerers, rod: { arcs } } } = works
    this.metal = new Metal(bench, () => this.lamps)
    this.burns = new Burns(bench, () => works.line.drifts.all, answerers)
    answerers.add(this.metal)
    answerers.add(this.burns)
    arcs.calm = calm
    works.hands.gear.suit.calm = calm
    arcs.cracks = (at) => this.cracked(at)
  }

  /* Whoever grazes near runs from the crack. */
  private cracked(at: Cell): void {
    for (const herd of this.ports.herds()) {
      if (herd.beasts.some((k) => !k.dead && apart(k, at) < LEAPS.scares)) {
        herd.scare(at, FRIGHT.lasts)
      }
    }
  }

  /* On a ground she comes to: a storm hangs where the rod stands or stood, and over some others that have air. */
  arrive(): void {
    this.leave()
    this.gathers(1)
  }

  /* She has flown on to the ground that lies `by` from the one before, and all that is near its end is still there. */
  crossed(by: Cell): void {
    const { works: { bench: { here: { ground } }, hands } } = this.ports
    const [w, h] = [ground?.w ?? 0, ground?.h ?? 0]
    const isNear = ({ col, row }: Cell): boolean => col > -CLOUD.stays && row > -CLOUD.stays && col < w + CLOUD.stays && row < h + CLOUD.stays
    hands.rod.arcs.carry(by)
    this.burns.carry(by)
    this.lamps.forEach((k) => moved(k, by))
    this.storms.forEach((k) => k.carry(by, (at) => this.lamps.some((q) => q === at)))
    if (ground !== null) {
      this.storms.filter((k) => !isNear(k.home)).forEach((k) => this.parts(k, ground.spot))
      this.away.forEach((_, spot) => this.returns(spot, shiftOf(spot, ground.spot), isNear))
    }
    this.gathers(0)
  }

  /* Out of sight a storm waits as it is, on its own ground. */
  private parts(storm: Storm, on: number): void {
    const by = shiftOf(on, storm.seed)
    const lamps = this.lamps.filter((k) => k.of === storm.seed)
    storm.carry(by, () => false)
    lamps.forEach((k) => moved(k, by))
    this.away.set(storm.seed, { storm, lamps, since: this.t })
    this.storms = this.storms.filter((k) => k !== storm)
    this.lamps = this.lamps.filter((k) => !lamps.includes(k))
  }

  /* It comes again as soon as it is near once more: its ground lies `by` from hers. */
  private returns(spot: number, by: Cell, isNear: (at: Cell) => boolean): void {
    const known = this.away.get(spot)
    if (known !== undefined && isNear(beyond(known.storm.home, by))) {
      this.away.delete(spot)
      known.storm.carry(by, () => false)
      for (const k of known.lamps) {
        moved(k, by)
        k.lit = Math.max(0, k.lit - this.t + known.since)
      }
      this.storms.push(known.storm)
      this.lamps.push(...known.lamps)
    }
  }

  /* `whole`: how much of its cloud is there at once. */
  private gathers(whole: number): void {
    const { works } = this.ports
    const { here, here: { ground }, yard: { key, things }, finds } = works.bench
    if (ground === null || key === null || ground.airless || this.storms.some((k) => k.seed === key.spot)) {
      return
    }
    const isOpen = ({ col, row }: Cell): boolean => here.at(col, row) >= 0 && here.wet(col, row) === 0 && !here.lost(col, row) && here.crown(col, row) === here.height(col, row) && !works.full(col, row, 0.4)
    const lies = things.find((k) => k.kind === ROD)
    const at = lies ?? (finds.gone(key, SITE.id) || hasStorm(key.spot) ? siteOf(ground, key.spot, isOpen) : null)
    if (at !== null) {
      this.storms.push(new Storm({ col: at.col, row: at.row }, key.spot, whole))
      this.lamps.push(...lampsOf(at, key.spot, isOpen))
    }
  }

  leave(): void {
    this.lamps = []
    this.storms = []
    this.away.clear()
    this.metal.clear()
    this.burns.clear()
  }

  /* `afoot`: he is out on foot. */
  step(dt: number, afoot: boolean): void {
    const { ports: { works: { bench, hands: { rod, answerers } }, sunny }, storms } = this
    this.t += dt
    for (const k of this.lamps) {
      k.lit = Math.max(0, k.lit - dt)
    }
    storms.forEach((k) => k.step(dt, bench, { arcs: rod.arcs, answerers, rod: afoot ? rod : null }))
    const under = Math.max(0, ...storms.map((k) => k.over(bench.pilot)))
    this.ports.works.hands.gear.suit.storm = under
    rod.fills = mix(1 / (sunny() ? CHARGE.sun : CHARGE.dark), 1 / CHARGE.storm, under)
  }

  /* On the ground, before anything that stands there. */
  under(p: Screen): void {
    const { storms, t, ports: { works, calm } } = this
    storms.forEach((k) => paintStormUnder(p, works.bench.here, k))
    paintFloods(p, works, t, calm)
  }

  standing(p: Screen): Standing[] {
    const { ports: { works: { bench: { here } } }, lamps, metal, burns, t } = this
    return [...standingLamps(p, here, lamps, metal, t), ...standingBrands(p, here, burns, t)]
  }

  /* What shines by itself, whatever the hour, and the cloud over all. */
  over(p: Screen): void {
    const { ports: { works, calm }, lamps, metal, burns, storms, t } = this
    const { here, pilot } = works.bench
    glowBrands(p, here, burns, t)
    glowLamps(p, here, lamps, metal, t)
    paintBolts(p, works, t, calm)
    for (const storm of storms) {
      const flash = works.hands.rod.arcs.light * storm.flash * (calm ? 0.35 : 1)
      paintStormOver(p, here, storm, { dry: here.ground?.dry ?? true, flash, him: { x: here.x(pilot.col), y: here.y(pilot.row, pilot.col) } })
    }
  }

  /* Of the cloud on the ground, from near: there the ground is laid with it, by cells of the world. */
  get shade(): CloudShade | null {
    const { at } = this.ports.works.bench.here.ground ?? { at: { col: 0, row: 0 } }
    return this.storms.length === 0 ? null : this.dims.under(this.storms.map(({ at: { col, row }, whole }) => ({ col: col + at.col, row: row + at.row, whole })))
  }

  /* What lifts the dark where no star shines. */
  get lights(): Lifts[] {
    const { ports: { works: { bench: { here }, hands: { rod } } }, lamps, burns, t } = this
    return [...blinks(rod.arcs, here), ...lampLights(here, lamps, t), ...brandLights(here, burns)]
  }
}
