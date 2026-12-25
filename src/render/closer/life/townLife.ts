import type { Plate } from '../bake/plate'
import type { TownGuide } from '../bake/guide'
import type { Light } from '../bake/ask'
import type { Layers } from '../layers'
import { FAMILY, type CloserCity } from '../types'
import { drawFall, drawFlocks, drawSmoke } from './air'
import { Boats } from './boats'
import { Brush } from './brush'
import { Crowd } from './crowd'
import { CLOUDED, FALLS_FROM, SPELL_S } from './life.constants'
import { Siege, type CityWar } from './siege'
import { Wheels } from './wheels'

/* What a town goes through now, as its people show it: how many still go about, whether they leave by the gates, and how many wheels roll. */
export interface Mood {
  about: number
  flee: boolean
  wheels: number
}

const MOOD: Readonly<Record<'calm' | 'war' | 'sick' | 'hungry', Mood>> = {
  calm: { about: 1, flee: false, wheels: 1 },
  war: { about: 0.55, flee: true, wheels: 0.5 },
  sick: { about: 0.18, flee: false, wheels: 0.4 },
  hungry: { about: 0.6, flee: true, wheels: 0.5 },
}
const moodOf = (city: CloserCity, war: boolean): Mood => (war ? MOOD.war : city.blight === 1 ? MOOD.sick : city.blight === 2 ? MOOD.hungry : MOOD.calm)

/* The longest step at once, in seconds. */
const STEP_MOST = 0.1
/* A still scene is set anew in so many steps of the star's height either way, and its wheels roll on so long first, to stand strung out along their way. */
const HOURS = 6
const SETTLE_S = 3

/* The weather of a place: a slow wave between a clear sky and a grey one, on a spell of its own. */
export function cloudsAt(time: number, seed: number): number {
  const t = time / SPELL_S + (seed & 255) / 16
  const wave = 0.5 + 0.3 * Math.sin(t) + 0.2 * Math.sin(t * 2.3 + 1.1)
  return CLOUDED.least + (CLOUDED.most - CLOUDED.least) * wave * wave
}

/* All that moves in one town, over its finished picture. It lives by the time it is given, so a pause holds everybody where they are. */
export class TownLife {
  crowd: Crowd
  private wheels: Wheels
  private readonly boats: Boats
  private readonly siege: Siege
  private readonly brush = new Brush()
  /* What the still scene was set for. */
  private heldFor = Number.NaN
  /* Without motion, what flies and falls is left out and the smoke holds. */
  private still = false

  constructor(private readonly seed: number, private readonly guide: TownGuide) {
    this.crowd = new Crowd(seed, guide.net)
    this.wheels = new Wheels(seed, guide.net)
    this.boats = new Boats(seed, guide.net)
    this.siege = new Siege(guide)
  }

  /* `dt` in seconds. */
  step(dt: number, city: CloserCity, layers: Layers, light: Light, war: boolean): void {
    this.still = false
    this.go(dt, city, layers, light, war)
  }

  private go(dt: number, city: CloserCity, layers: Layers, light: Light, war: boolean): void {
    const mood = moodOf(city, war)
    const by = Math.min(STEP_MOST, dt)
    this.crowd.step(by, layers, city.family === FAMILY.deepglow ? 1 : light.up, mood.about, mood.flee)
    this.wheels.step(by, layers, city.eraNow, mood.wheels * (light.up > 0 ? 1 : 0.6))
    this.boats.step(by, city.eraNow, layers.now)
  }

  /* The same without motion: everybody stands somewhere on their way, and only a new hour, a new age or trouble sets them out anew. */
  hold(city: CloserCity, layers: Layers, light: Light, war: boolean): void {
    this.still = true
    const trouble = war ? 3 : city.blight
    const sign = ((Math.round(light.up * HOURS) + HOURS) * 64 + city.eraNow * 4 + trouble) * 4096 + layers.now
    if (sign === this.heldFor) {
      return
    }
    this.heldFor = sign
    this.crowd = new Crowd(this.seed, this.guide.net)
    this.wheels = new Wheels(this.seed, this.guide.net)
    this.go(0, city, layers, light, war)
    for (let t = 0; t < SETTLE_S; t += STEP_MOST) {
      this.wheels.step(STEP_MOST, layers, city.eraNow, moodOf(city, war).wheels * (light.up > 0 ? 1 : 0.6))
    }
  }

  draw(plate: Plate, out: Uint32Array, city: CloserCity, layers: Layers, light: Light, time: number, war: CityWar | null): void {
    const { brush, guide, still } = this
    const deep = city.family === FAMILY.deepglow
    brush.begin(plate, out)
    this.boats.draw(brush, city.eraNow, layers.now, light.up)
    this.wheels.draw(brush, light.up)
    this.crowd.draw(brush)
    const winter = light.turns * Math.max(0, Math.cos(((light.season - 3.5) / 2) * Math.PI))
    if (!deep) {
      drawSmoke(plate, brush, still ? 0 : time, light.up, Math.max(winter, guide.cold))
    }
    if (war !== null) {
      this.siege.draw(brush, plate, war, layers, light.up, time, still)
    }
    if (still) {
      return
    }
    drawFlocks(brush, time, light.up, guide.x, guide.y, deep)
    const clouds = cloudsAt(time, this.seed)
    if (!deep && !guide.dry && clouds > FALLS_FROM) {
      drawFall(plate, brush, time, clouds, Math.max(winter, guide.cold) > 0.5)
    }
  }
}
