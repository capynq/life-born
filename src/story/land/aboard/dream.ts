import type { Sun } from '../../../render/closer/light/sun'
import { clamp, hash, mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { FRAME } from '../ground/ground.constants'
import type { View } from '../view/groundView'
import { CREEP, HOMES, OVER, SNOW, TIDE } from './aboard.constants'
import type { Ages } from './ages/ages'
import { SHORE } from './ages/ages.constants'
import type { Growth } from './growth/growth'
import { growthOf } from './growth/growthOf'
import { InkTable, type Stuffs } from './view/inkTable'
import { Page } from './view/page'
import { paintAges, type Moment } from './view/paintAges'
import { Stream } from './view/stream'
import { Wheel } from './view/wheel'

/* One made picture of the ages, and the colours it had before the land came to life. */
interface Sheet {
  ages: Ages
  before: Uint8Array
  film: Uint8Array
  table: InkTable
  growth: Growth
}

/* The land as a sleeper sees it. It lies over the ground while he sleeps, and is gone when all stands still again. */
export class Dream {
  readonly wheel: Wheel
  /* How much of it lies over the ground. */
  share = 0
  private now: Sheet | null = null
  private was: Sheet | null = null
  private show = 1
  /* Seconds since all that comes has come. */
  private rests = 0
  /* How far the green has crept. */
  private crept = 0
  /* How much of the world's own mats lies, 0 to 1. */
  private mats = 0
  private readonly stream = new Stream()
  private readonly page = new Page()
  private readonly snow = new Soft(64, SNOW.eager)
  private readonly tide = { col: new Int16Array(FRAME.w), row: new Int16Array(FRAME.h) }
  private readonly much = new Soft(0, 0.8)
  /* How much faster than at first the days pass beside a people. */
  haste = 1
  private t = 0
  private light: Sun | null = null

  constructor(private readonly calm: boolean) {
    this.wheel = new Wheel(calm)
  }

  /* The ages of a ground are there. The first ones wait for a sleep; later ones come through those before. */
  take(ages: Ages): void {
    const { now } = this
    const goesOn = now !== null && this.share > 0
    const had = goesOn ? now.ages.kind : null
    const grows = goesOn && (ages.kind === 'homes' ? had !== 'homes' : ages.kind === 'wood' && had === 'bare')
    const same = goesOn && had === ages.kind
    const growth = same && now.ages.living === ages.living ? now.growth : growthOf(ages, same ? now.growth.front : grows ? 0 : 1)
    const old = now !== null && ages.kind === 'wood' && !growth.grown ? now : { before: ages.land, film: ages.film }
    this.was = goesOn ? now : null
    this.show = goesOn ? 0 : 1
    this.now = { ages, before: old.before, film: old.film, table: new InkTable(), growth }
    if (!goesOn) {
      this.page.blot()
      this.wheel.put(ages.home)
    }
  }

  /* The land about her lives. */
  get isGreen(): boolean {
    return this.now !== null && this.now.ages.living && this.share > 0
  }

  /* How much of the village stands: all of it when he is awake. */
  get homes(): number {
    const { now, share, show } = this
    return share <= 0 ? 1 : now?.ages.kind === 'homes' && (show >= 1 || now.growth.front > 0) ? now.growth.front : 0
  }

  /* The village has come, and he has seen it for a moment. */
  get settled(): boolean {
    return this.now?.ages.kind === 'homes' && this.rests > HOMES.beat
  }

  drop(): void {
    this.now = null
    this.was = null
    this.share = 0
    this.show = 1
  }

  /* `kelvin` is how warm the world is now, `spread` how far from the first steps it is green, `mats` whether it has its own along the shores. */
  step(dt: number, asleep: boolean, kelvin: number, spread: number, mats = false): void {
    const { now, wheel } = this
    const lies = mats ? 1 : 0
    const turns = dt / OVER.mats
    this.mats = this.share <= 0 ? lies : clamp(lies, this.mats - turns, this.mats + turns)
    if (now === null) {
      return
    }
    this.t += dt
    const { growth, ages: { home, kind } } = now
    this.crept = this.share <= 0 ? spread : Math.min(spread, this.crept + dt * (asleep ? CREEP.asleep : CREEP.awake))
    const over = asleep || !wheel.isHome(home) || this.isUnderWay(growth, spread)
    this.share = clamp(this.share + (over ? dt / OVER.come : -dt / OVER.go))
    this.show = Math.min(1, this.show + dt / OVER.change)
    if (this.show >= 1) {
      this.was = null
    }
    if (this.share <= 0) {
      this.page.blot()
      return
    }
    wheel.step(dt, asleep && this.share >= 1, home, kind === 'homes' && this.show >= 1, this.haste)
    if (kind !== 'homes' || this.show >= 1) {
      growth.step(dt, asleep, this.calm ? 0 : wheel.soft)
    }
    this.rests = growth.grown && this.show >= 1 ? this.rests + dt : 0
    this.stream.step(dt, asleep && !this.calm)
    this.snow.step(asleep && now.ages.tidal ? 64 - this.winter(kelvin) : 64, dt)
    this.wash(this.much.step(asleep && now.ages.tidal && !this.calm ? 1 : 0, dt))
    this.light = wheel.sun(now.ages)
  }

  /* Something is still to come before his eyes. */
  private isUnderWay({ grown }: Growth, spread: number): boolean {
    return !grown || this.show < 1 || this.crept < Math.min(spread, CREEP.all)
  }

  /* How far down the snow lies now: as far as the warmth of the world lets it, and it comes and goes. */
  private winter(kelvin: number): number {
    const swing = this.calm ? 0.5 : 0.5 - 0.5 * Math.cos(this.t * SNOW.pace)
    return SNOW.deep * clamp((SNOW.none - kelvin) / (SNOW.none - SNOW.all)) * (SNOW.lies + (1 - SNOW.lies) * swing)
  }

  /* The sea comes and goes, and never along one line. */
  private wash(much: number): void {
    const { t, tide } = this
    const swing = Math.sin(t * TIDE.pace) * TIDE.most * SHORE.steps * much
    const wander = TIDE.wander * SHORE.steps * much
    for (let i = 0; i < tide.col.length; i++) {
      tide.col[i] = Math.round(swing + wander * Math.sin(i * 0.031 + t * 0.31 + Math.sin(i * 0.011)))
    }
    for (let j = 0; j < tide.row.length; j++) {
      tide.row[j] = Math.round(wander * 0.7 * Math.sin(j * 0.047 - t * 0.23) + (hash(j, 3) - 0.5) * 2 * much)
    }
  }

  paint(p: Screen, view: View): void {
    const { now, was, share, light } = this
    if (now === null || light === null || share <= 0) {
      return
    }
    const { page, show, crept: reach } = this
    page.look(p, view, was !== null || share < 1)
    if (was !== null) {
      this.lay(was, light, reach, 1)
    }
    this.lay(now, light, reach, was === null ? 1 : show)
    page.over(p, view, share)
  }

  private lay({ ages, before, film, table, growth }: Sheet, light: Sun, reach: number, share: number): void {
    const { wheel, stream, tide } = this
    const snow = this.snow.x
    const stuffs: Stuffs = [before, film, ages.land]
    table.mix(stuffs, ages.mats, light, snow < 63)
    const moment: Moment = { wheel, growth, stream, table, reach, mats: this.mats, snow, tide, share: Math.round(share * 256) }
    paintAges(this.page, ages, moment)
  }

  /* Where the light comes from now, for what stands on the ground; null when the ground's own sun shines. */
  get sun(): Sun | null {
    return this.share > 0 ? this.light : null
  }

  /* How far it is night, 0 to 1. */
  get night(): number {
    return this.share * (this.light?.lamps ?? 0)
  }

  /* What is left of the day's colours on things that stand there: white by day, blue at night. */
  get tint(): RGB {
    const { light, share } = this
    if (light === null || share <= 0) {
      return [1, 1, 1]
    }
    const of = (c: 0 | 1 | 2): number => mix(1, Math.min(1.05, (light.sky[c] + light.beam[c] * 0.62) / DAY[c]), share)
    return [of(0), of(1), of(2)]
  }
}

/* What the same reckoning gives on a clear morning, by whose light everything that stands there is drawn. */
const DAY: RGB = [0.95, 0.86, 0.82]
