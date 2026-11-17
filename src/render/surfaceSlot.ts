import { axialTiltRad, dayLength, generateClimate, generateSurface, planetSeed, seasonBucket, type Climate, type Surface } from '../surface'
import type { PlanetClass, PlanetSpec } from '../systems/types'

const CLIMATE_BUCKET_K = 5
const TAU = 2 * Math.PI

export class PortraitSurface {
  private surface: Surface | null = null
  private planet: PlanetSpec | null = null
  private seed = 0
  private cls: PlanetClass | null = null
  private wet = false
  private period = 1
  private bucket = Number.NaN
  private phase = -1
  private seasonValue = 0
  private tiltValue = 0
  private climate: Climate | null = null

  get current(): Surface | null {
    return this.surface
  }

  get day(): number {
    return this.period
  }

  get season(): number {
    return this.seasonValue
  }

  get tilt(): number {
    return this.tiltValue
  }

  orbitSeasonAt(gameTime: number): number {
    if (this.planet === null || !(this.planet.period > 0)) {
      return 0
    }
    const phase = gameTime / this.planet.period + this.planet.m0 / TAU
    return phase - Math.floor(phase)
  }

  get climateMap(): Climate | null {
    return this.climate
  }

  select(
    planet: PlanetSpec,
    cls: PlanetClass,
    starSeed: number,
    planetIndex: number,
    tempK: number,
    season = 0,
    axialTilt?: number,
  ): Surface {
    const seed = planetSeed(starSeed, planetIndex)
    const bucket = Math.round(tempK / CLIMATE_BUCKET_K)
    const tilt = axialTilt ?? axialTiltRad(seed)
    if (this.surface !== null && seed === this.seed && cls === this.cls && planet.wet === this.wet) {
      if (bucket !== this.bucket || tilt !== this.tiltValue || seasonBucket(season) !== this.phase) {
        this.bucket = bucket
        this.tiltValue = tilt
        this.seasonValue = season
        this.planet = planet
        this.refreshClimate()
      }
      return this.surface
    }
    this.surface = generateSurface(planet, cls, seed)
    this.planet = planet
    this.seed = seed
    this.cls = cls
    this.wet = planet.wet
    this.period = dayLength(planet, seed)
    this.bucket = bucket
    this.tiltValue = tilt
    this.seasonValue = season
    this.refreshClimate()
    return this.surface
  }

  setSeason(season: number): boolean {
    if (this.surface === null || this.planet === null || seasonBucket(season) === this.phase) {
      return false
    }
    this.seasonValue = season
    this.refreshClimate()
    return true
  }

  private refreshClimate(): void {
    if (this.surface === null || this.planet === null) {
      return
    }
    this.phase = seasonBucket(this.seasonValue)
    this.climate = generateClimate(this.surface, this.planet, this.bucket * CLIMATE_BUCKET_K, this.seasonValue, this.tiltValue)
  }
}
