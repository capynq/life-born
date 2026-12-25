import { axialTiltRad, dayLength, generateClimate, generateSurface, moonSurface, planetSeed, ringKeyOf, ringSpecFor, seasonBucket, type Climate, type Surface } from '../surface'
import { moonClimate, rampInputsOf } from '../surface/climate'
import { ageTierOf, metalTierOf, NEUTRAL_LOOK, toneBucketOf, type PlanetLook } from '../surface/look'
import { civKeyOf, CIV_KEYS } from '../surface/civLook'
import { LIFE_CODES, lifeCodeOf, sownCodeOf } from '../surface/lifeGate'
import { lockOf } from '../systems/classify'
import { AU_PER_X } from '../systems/constants'
import type { WorldFacts } from './living/livingWorld'
import type { MoonSpec, PlanetClass, PlanetLock, PlanetSpec } from '../systems/types'

export const CLIMATE_BUCKET_K = 5
const TAU = 2 * Math.PI
const TONE_CODES = 16
const AGE_CODES = 3
const TINT_CODES = 4 * AGE_CODES * TONE_CODES

/* A look as the paint tells it apart. */
export function lookCode(look: PlanetLook): number {
  const tint = (metalTierOf(look.metals) * AGE_CODES + ageTierOf(look.age)) * TONE_CODES + toneBucketOf(look.tone)
  return ((sownCodeOf(look.sown) * TINT_CODES + tint) * LIFE_CODES + lifeCodeOf(look.life)) * CIV_KEYS + civKeyOf(look.civ)
}

export function lockFor(planet: PlanetSpec, look: PlanetLook): PlanetLock {
  return look.lum === undefined ? 'free' : lockOf(planet, planet.x * AU_PER_X, look.lum)
}

export class PortraitSurface {
  private surface: Surface | null = null
  private planet: PlanetSpec | null = null
  private seed = 0
  private cls: PlanetClass | null = null
  private wet = false
  private bare = false
  private moonKey = ''
  private ringKey = '-'
  private ringX = Number.NaN
  private ringMass = Number.NaN
  private ringName = ''
  private look: PlanetLook = NEUTRAL_LOOK
  private lookKey = -1
  private period = 1
  private lockNow: PlanetLock = 'free'
  private bucket = Number.NaN
  private phase = -1
  private seasonValue = 0
  private tiltValue = 0
  private climate: Climate | null = null

  get current(): Surface | null {
    return this.surface
  }

  get lookStamp(): number {
    return this.lookKey
  }

  get day(): number {
    return this.period
  }

  /* A world turned one face to its star: its globe keeps the sub-stellar point where the light falls. */
  get locked(): boolean {
    return this.lockNow === 'locked'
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

  /* What the world pictured is, for what happens on it (living/livingWorld.ts). */
  get facts(): WorldFacts | null {
    return this.planet === null ? null : { planet: this.planet, look: this.look, moon: this.moonKey !== '' }
  }

  select(
    planet: PlanetSpec,
    cls: PlanetClass,
    starSeed: number,
    planetIndex: number,
    tempK: number,
    season = 0,
    axialTilt?: number,
    look: PlanetLook = NEUTRAL_LOOK,
  ): Surface {
    const seed = planetSeed(starSeed, planetIndex)
    const bucket = Math.round(tempK / CLIMATE_BUCKET_K)
    const tilt = axialTilt ?? axialTiltRad(seed)
    const code = lookCode(look)
    const lock = lockFor(planet, look)
    const ringChanged = this.ringChanged(planet, cls)
    if (this.surface !== null && seed === this.seed && cls === this.cls && planet.wet === this.wet && (planet.bare === true) === this.bare && this.moonKey === '' && !ringChanged) {
      if (bucket !== this.bucket || tilt !== this.tiltValue || seasonBucket(season) !== this.phase || code !== this.lookKey || lock !== this.lockNow) {
        this.lockNow = lock
        this.period = dayLength(planet, seed, lock)
        this.bucket = bucket
        this.tiltValue = tilt
        this.seasonValue = season
        this.planet = planet
        this.look = look
        this.lookKey = code
        this.refreshClimate()
      }
      return this.surface
    }
    this.surface = generateSurface(planet, cls, seed)
    this.planet = planet
    this.seed = seed
    this.cls = cls
    this.wet = planet.wet
    this.bare = planet.bare === true
    this.moonKey = ''
    this.lockNow = lock
    this.period = dayLength(planet, seed, lock)
    this.bucket = bucket
    this.tiltValue = tilt
    this.seasonValue = season
    this.look = look
    this.lookKey = code
    this.refreshClimate()
    return this.surface
  }

  /* A moon is painted by its kind (barren, icy or volcanic), as the card names it, with no atmosphere and no weather. */
  selectMoon(moon: MoonSpec, asPlanet: PlanetSpec, parentCls: PlanetClass, parentSeed: number, moonIndex: number, tempK: number, season = 0, look: PlanetLook = NEUTRAL_LOOK): Surface {
    const key = `${parentSeed >>> 0}|${moonIndex}|${parentCls}`
    const bucket = Math.round(tempK / CLIMATE_BUCKET_K)
    const code = lookCode(look)
    if (this.surface !== null && this.moonKey === key) {
      if (bucket !== this.bucket || code !== this.lookKey) {
        this.bucket = bucket
        this.look = look
        this.lookKey = code
        this.planet = asPlanet
        this.refreshClimate()
      }
      this.seasonValue = season
      return this.surface
    }
    this.surface = moonSurface(moon, parentCls, parentSeed, moonIndex)
    this.planet = asPlanet
    this.seed = parentSeed
    this.cls = null
    this.wet = false
    this.moonKey = key
    this.lockNow = 'free'
    this.period = dayLength(asPlanet, parentSeed ^ moonIndex)
    this.bucket = bucket
    this.tiltValue = 0
    this.seasonValue = season
    this.look = look
    this.lookKey = code
    this.phase = -1
    this.refreshClimate()
    return this.surface
  }

  setSeason(season: number): boolean {
    if (this.surface === null || this.planet === null || this.moonKey !== '' || seasonBucket(season) === this.phase) {
      return false
    }
    this.seasonValue = season
    this.refreshClimate()
    return true
  }

  private ringChanged(planet: PlanetSpec, cls: PlanetClass): boolean {
    if (planet.x === this.ringX && planet.massEarth === this.ringMass && planet.name === this.ringName) {
      return false
    }
    this.ringX = planet.x
    this.ringMass = planet.massEarth
    this.ringName = planet.name
    const key = ringKeyOf(ringSpecFor(planet, cls))
    const changed = key !== this.ringKey
    this.ringKey = key
    return changed
  }

  private refreshClimate(): void {
    if (this.surface === null || this.planet === null) {
      return
    }
    this.phase = seasonBucket(this.seasonValue)
    const tempK = this.bucket * CLIMATE_BUCKET_K
    this.climate =
      this.moonKey === ''
        ? generateClimate(this.surface, this.planet, tempK, this.seasonValue, this.tiltValue, this.look)
        : moonClimate(this.surface, tempK, rampInputsOf(this.surface, this.planet, tempK, this.look))
  }
}
