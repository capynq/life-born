import type { Climate, Surface } from '../../surface/types'
import { isCloudWorld } from '../../surface/morphPlan'
import { ageTierOf } from '../../surface/look'
import type { Framebuffer } from '../framebuffer'
import type { SpriteBuffers } from '../closeGlobeSprite'
import { blankShading, type Shading } from '../closeGlobeShade'
import { SKY_TURN_S } from '../relief/cloud.constants'
import { cloudClock } from '../relief/cloudClock'
import type { CloudView } from '../relief/cloudView'
import { ramp01 } from '../relief/groundGrid'
import type { ReliefLook } from '../relief/reliefLook'
import { motionStill, shownWall } from '../starTime'
import { ALONE, flareAt, type Around } from './around'
import { drawAurora } from './aurora'
import { drawOval, drawSpot } from './deckStorms'
import { cellsNow, Lightning, type Thunder } from './lightning'
import { BOLT, CHANGE_S, FROM_R } from './living.constants'
import type { LivingFrame } from './livingFrame'
import { stepOf, type Weather } from './livingStep'
import { livingWorldOf, polarOf, type LivingWorld, type WorldFacts } from './livingWorld'
import { drawMeteor, meteorAt } from './meteors'
import { drawAsh, drawFountain } from './plumes'
import { drawSeaStorm } from './seaStormDraw'
import { StormEase } from './stormEase'
import { formOf, readyForm, settleForms, SWIRL } from './stormForm'
import { workOf } from './vents'

/* One picture of a globe, as its drawer hands it over once the globe itself is on the framebuffer. */
export interface LivingPicture {
  surface: Surface
  climate: Climate | undefined
  look: ReliefLook
  facts: WorldFacts | null
  locked: boolean
  s: Shading
  buf: SpriteBuffers
  half: number
  halfY: number
  ix: number
  iy: number
  clouds: CloudView | null
  /* How far the clouds have slid round, in turns; the page's own clock when absent. */
  sky: number | undefined
  /* A picture drawn a single time: whatever is made in slices is made at once, and nothing is caught mid-flash. */
  once?: boolean
  /* A globe marked with its people's wars and countries: only the lights over its poles are shown with them. */
  marked?: boolean
}

interface Known {
  surface: Surface
  climate: Climate | undefined
  key: string
  world: LivingWorld
}

/* All else that decides what happens on a world: with its ground and its climate, two worlds alike in it show the same. */
function keyOf(p: LivingPicture, facts: WorldFacts, around: Around): string {
  const { planet, moon, look } = facts
  return [polarOf(p.look.sides[0].air !== null, facts, around, p.locked), ageTierOf(look.age), look.life ?? -1, planet.massEarth, moon, around.alive, around.belt, around.squeezed, p.locked, isCloudWorld(p.surface), p.look.sky !== null, p.look.sides[0].air !== null].join('|')
}

/* What happens on a world looked at (LB-142), drawn over its globe each frame so that the globe itself need not be drawn again: storms, then ash, then lights. It shows as much of it as the globe is large enough for. All of it follows from the world and the clock; only while a world's own surface or seas change does it ease from what it was. */
export class LivingLayer {
  /* What lies about the world. */
  around: Around | undefined = undefined
  private seed = Number.NaN
  private known: Known | null = null
  /* When the world shown last changed its own ground, and when it was last drawn. */
  private since = Number.NEGATIVE_INFINITY
  private last = Number.NaN
  private marked = false
  private readonly ease = new StormEase()
  private readonly lightning = new Lightning()
  private readonly frame = { s: blankShading() } as LivingFrame

  /* The world as it is now. Part way through a change of its surface it is what it was; then what is new comes up slowly. Another world is shown as it is at once, and so is a change that comes while the clock stands still, which could never bring it up. */
  private worldOf(p: LivingPicture, seconds: number, still: boolean): LivingWorld | null {
    const { seed } = p.surface
    const same = seed === this.seed
    if (!same) {
      this.seed = seed
      this.known = null
      this.since = Number.NEGATIVE_INFINITY
      this.ease.snap()
    }
    if (p.facts === null || p.climate?.mix !== undefined) {
      return this.known?.world ?? null
    }
    const around = this.around ?? ALONE
    const key = keyOf(p, p.facts, around)
    const was = this.known
    if (was === null || was.surface.terrain !== p.surface.terrain || was.climate !== p.climate || was.key !== key) {
      this.known = { surface: p.surface, climate: p.climate, key, world: livingWorldOf(p.surface, p.climate, p.look, p.facts, around, p.locked) }
      if (still || seconds === this.last) {
        this.since = Number.NEGATIVE_INFINITY
        this.ease.snap()
      } else if (same && was?.surface.terrain !== p.surface.terrain) {
        this.since = seconds
      }
    }
    return this.known?.world ?? null
  }

  /* Makes at once what is otherwise made in slices, for a globe that is to be drawn a single time. */
  settle(): void {
    settleForms()
  }

  /* Moves on as what was last drawn does, for a picture drawn again only when something in it has moved. */
  stepNow(): number {
    const world = this.known?.world
    if (world === undefined || motionStill()) {
      return 0
    }
    const f = this.frame
    f.seconds = cloudClock.turns * SKY_TURN_S
    const changing = f.seconds - this.since < CHANGE_S
    return stepOf(f, world, this.marked ? null : this.weatherOf(f, world), this.lightning, this.seed, changing)
  }

  draw(fb: Framebuffer, p: LivingPicture): void {
    const { R } = p.s
    if (R < FROM_R.aurora) {
      return
    }
    const seconds = (p.sky ?? cloudClock.turns) * SKY_TURN_S
    const still = motionStill() || p.once === true
    const world = this.worldOf(p, seconds, still)
    this.last = seconds
    if (world === null) {
      return
    }
    const f = this.frame
    f.fb = fb
    Object.assign(f.s, p.s)
    f.buf = p.buf
    f.look = p.look
    f.half = p.half
    f.halfY = p.halfY
    f.ix = p.ix
    f.iy = p.iy
    f.clouds = p.clouds
    f.seconds = seconds
    f.still = still
    const tone = p.facts?.look.tone ?? 1
    f.flare = still || this.around === undefined ? 0 : flareAt(this.around.starId, tone, shownWall())
    this.marked = p.marked === true
    const fresh = still ? 1 : ramp01(0, CHANGE_S, seconds - this.since)
    if (still) {
      this.ease.snap()
    }
    if (!this.marked) {
      this.drawWeather(f, world, fresh, p.once === true)
    }
    drawAurora(f, this.seed, world.polar * fresh, world.breath)
  }

  private weatherOf(f: LivingFrame, world: LivingWorld): Weather {
    const storms = f.s.clouds ? this.ease.at(f.seconds, world.storms?.at(f.seconds) ?? []) : []
    const spots = world.deck?.at(f.seconds) ?? []
    return { storms, spots, clouds: () => cloudsOf(f, world, storms, spots) }
  }

  /* Storms, ash, lightning and meteors: all that lies between the eye and the ground. */
  private drawWeather(f: LivingFrame, world: LivingWorld, fresh: number, whole: boolean): void {
    const { R } = f.s
    const { seconds } = f
    const weather = this.weatherOf(f, world)
    if (R >= FROM_R.storm) {
      for (const storm of weather.storms) {
        const form = readyForm(formOf(storm.key), whole)
        if (form !== null) {
          drawSeaStorm(f, storm, form)
        }
      }
    }
    if (world.deck !== null && R >= FROM_R.storm) {
      const swirl = R >= FROM_R.oval && world.deck.ovals.length > 0 ? readyForm(SWIRL, whole) : null
      if (swirl !== null) {
        world.deck.ovals.forEach((o) => drawOval(f, o, swirl))
      }
      const form = weather.spots.length === 0 ? null : readyForm(formOf(this.seed), whole)
      if (form !== null) {
        weather.spots.forEach((spot) => drawSpot(f, spot, form))
      }
    }
    if (R >= FROM_R.plume) {
      for (const vent of world.vents) {
        const work = workOf(vent, seconds) * fresh
        if (world.airy) {
          drawAsh(f, vent, work)
        } else {
          drawFountain(f, vent, work)
        }
      }
    }
    if (!f.still && R >= FROM_R.bolt) {
      this.lightning.draw(f, this.seed, weather.clouds)
    }
    if (!f.still && world.meteorS > 0 && R >= FROM_R.meteor) {
      const meteor = meteorAt(this.seed, seconds, world.meteorS)
      if (meteor !== null) {
        drawMeteor(f, meteor)
      }
    }
  }
}

/* Every cloud of a globe that lightning may strike in just now. */
function cloudsOf(f: LivingFrame, world: LivingWorld, storms: Weather['storms'], spots: Weather['spots']): Thunder[] {
  const great: Thunder[] = storms.filter((o) => o.power >= BOLT.leastPower).map((o) => ({ key: o.key, lon: o.lon, lat: o.lat, wide: o.r, tall: o.r }))
  spots.filter((o) => o.power >= BOLT.leastPower).forEach((o) => great.push({ key: o.key, lon: o.lon, lat: o.lat, wide: (o.tall * o.long) / 2, tall: o.tall / 2 }))
  return f.s.clouds && world.cells.length > 0 ? [...great, ...cellsNow(f, world.cells, great)] : great
}
