import type { CloseGlobe } from '../render/closeGlobe'
import type { Light } from '../render/closer/bake/ask'
import { starTintOf } from '../render/relief/reliefRamps'
import type { PortraitSurface } from '../render/surfaceSlot'
import type { Projected } from '../render/worldMarks'
import { rockTintOf } from '../surface/look'
import type { Climate } from '../surface/types'
import { DAYS_A_SECOND, FAIR, FULL_TILT, ROOMS, SEASONS_FROM, SKY_EASE_S, YEARS_A_SECOND } from './citySky.constants'

const smooth = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/* What the sky reads of the world under it: its globe as shaded, its slot and the time it was drawn at. */
export interface SkyOver {
  globe: Pick<CloseGlobe, 'cellOnScreen'>
  slot: Pick<PortraitSurface, 'day' | 'locked' | 'tilt' | 'orbitSeasonAt' | 'climateMap'>
  time: number
}

/* The light over a city, read off the globe it stands on: which way the star lies and how high, its colour, and the season of that place. It moves with the world's own day and year; where they would turn faster than an eye can follow it stands still, so nothing flickers. */
export class CitySky {
  readonly light: Light = { side: FAIR.side, up: FAIR.up, tint: [1, 1, 1], season: 1, turns: 0, rock: null, ink: {} }
  private readonly at: Projected = { x: 0, y: 0, front: false, lit: 0 }
  /* The way to the star, east, south and up. */
  private readonly way = { e: Number.NaN, s: 0, up: 0 }
  private climate: Climate | null = null
  private lastTime = Number.NaN
  private days = 0
  private years = 0

  /* Another city: its light is there at once. */
  reset(): void {
    this.way.e = Number.NaN
    this.lastTime = Number.NaN
    this.days = 0
    this.years = 0
  }

  /* `dt` in seconds. */
  follow(over: SkyOver, cell: number, cols: number, rows: number, dt: number): void {
    const first = Number.isNaN(this.way.e)
    this.pace(over, dt)
    const calm = over.slot.locked ? 0 : smooth(DAYS_A_SECOND[0], DAYS_A_SECOND[1], this.days)
    const col = cell % cols
    const row = (cell - col) / cols
    const lit = (c: number, r: number): number => over.globe.cellOnScreen(Math.min(rows - 1, Math.max(0, r)) * cols + ((c + cols) % cols), cols, rows, this.at)?.lit ?? 0
    const lat = Math.PI / 2 - ((row + 0.5) / rows) * Math.PI
    const east = (lit(col + 2, row) - lit(col - 2, row)) / Math.max(0.2, Math.cos(lat)) / 2
    const south = (lit(col, row + 2) - lit(col, row - 2)) * ((cols / rows) / 2)
    const up = lit(col, row)
    const flat = Math.hypot(east, south) || 1
    const reach = Math.sqrt(Math.max(0, 1 - up * up))
    const ease = first ? 1 : Math.min(1, dt / SKY_EASE_S)
    const fair = Math.sqrt(1 - FAIR.up * FAIR.up)
    const toward = (now: number, real: number, still: number): number => now + (real + (still - real) * calm - now) * ease
    this.way.e = toward(first ? 0 : this.way.e, (east / flat) * reach, Math.cos(FAIR.side) * fair)
    this.way.s = toward(this.way.s, (south / flat) * reach, Math.sin(FAIR.side) * fair)
    this.way.up = toward(this.way.up, up, FAIR.up)
    this.light.side = Math.atan2(this.way.s, this.way.e)
    this.light.up = this.way.up
    this.year(over, lat, ease)
    this.colours(over.slot.climateMap)
  }

  /* How fast days and years pass over the land now. */
  private pace(over: SkyOver, dt: number): void {
    if (!Number.isNaN(this.lastTime) && dt > 0) {
      const gone = Math.abs(over.time - this.lastTime) / dt
      const a = Math.min(1, dt / SKY_EASE_S)
      const bit = 1e-3
      const turn = over.slot.orbitSeasonAt(over.time + bit) - over.slot.orbitSeasonAt(over.time)
      this.days += (gone / Math.max(1e-6, over.slot.day) - this.days) * a
      this.years += ((gone * (turn - Math.floor(turn))) / bit - this.years) * a
    }
    this.lastTime = over.time
  }

  private year(over: SkyOver, lat: number, ease: number): void {
    const { light } = this
    const phase = over.slot.orbitSeasonAt(over.time) * 4
    const deep = Math.min(1, Math.abs(over.slot.tilt) / FULL_TILT) * smooth(SEASONS_FROM[0], SEASONS_FROM[1], Math.abs(lat))
    const calm = smooth(YEARS_A_SECOND[0], YEARS_A_SECOND[1], this.years)
    light.season = (lat >= 0 ? phase : phase + 2) % 4
    light.turns += (deep * (1 - calm) - light.turns) * ease
  }

  private colours(climate: Climate | null): void {
    if (climate === this.climate) {
      return
    }
    this.climate = climate
    const inputs = climate?.tint
    this.light.tint = (inputs === undefined ? null : starTintOf(inputs)) ?? [1, 1, 1]
    this.light.rock = inputs === undefined ? null : rockTintOf(inputs.look.metals, inputs.look.age, inputs.massEarth, inputs.tempK)
  }

  /* How many of the windows that are ever lit are lit now. */
  get rooms(): number {
    const { up } = this.light
    return smooth(ROOMS.first, ROOMS.all, up) * (1 - (1 - ROOMS.left) * smooth(ROOMS.late, ROOMS.deep, up))
  }
}
