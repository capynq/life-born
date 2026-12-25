import type { LoneDisc } from '../render/birthDisc/loneBook'
import type { PlanetLook } from '../surface/look'
import type { PlanetClass, PlanetSpec } from '../systems/types'
import { artBox } from './artUnit'
import { element } from './dom'
import { PlanetPortrait, type Vec2 } from './portrait'
import { RARE_LIT_SHARE, RARE_MAKE_MS, RARE_SUN_SHARE, TROJAN_PICTURE } from './rareTile.constants'
import { StarPortrait, type StarLook } from './starPortrait'
import { TrojanPicture } from './trojanPicture'

export interface RareWorldLook {
  planet: PlanetSpec
  cls: PlanetClass
  starSeed: number
  tempK: number
  look?: PlanetLook | undefined
  /* The birth disc of a world with no star, null when it has none; undefined for a world of a star. */
  lone?: LoneDisc | null | undefined
}

/* What a picture of a rare thing shows: a body, a world, or a world under its sun. */
export interface RareLook {
  star?: StarLook | undefined
  world?: RareWorldLook | undefined
  /* The seed of the two swarms on the orbit of its world, which then stands over its sun. */
  swarms?: number | undefined
}

/* The sun of a picture stands top left of its world. */
const LIGHT: Vec2 = { x: -Math.SQRT1_2, y: -Math.SQRT1_2 }

/* A small picture of a rare thing (LB-144) in the game's own painters, on a tile of the finder or on a toast. It is of one kind for good: always a body, a world, or a world under its sun. */
export class RarePicture {
  readonly node: HTMLElement
  private body: StarPortrait | null = null
  private sun: StarPortrait | null = null
  private globe: PlanetPortrait | null = null
  private swarms: TrojanPicture | null = null
  private made = ''
  private grounded = ''

  constructor(private readonly art: number) {
    this.node = element('span', 'rare-picture')
    artBox(this.node, art)
    this.node.setAttribute('aria-hidden', 'true')
  }

  /* False while it is still being made, a slice each time it is asked. */
  show(look: RareLook, realTime?: number): boolean {
    const { star, world, swarms } = look
    if (swarms !== undefined) {
      this.orbit().show(swarms)
    }
    if (world !== undefined) {
      if (this.globe === null) {
        this.globe = this.put(new PlanetPortrait(this.part(star === undefined ? 1 : swarms === undefined ? RARE_LIT_SHARE : TROJAN_PICTURE.giant)), 'rare-globe')
        return false
      }
      const key = `${world.starSeed}|${world.planet.index}`
      if (key !== this.made) {
        if (this.globe.prepare(RARE_MAKE_MS, world.planet, world.cls, world.starSeed, world.planet.index, world.tempK, world.look)) {
          this.made = key
        }
        return false
      }
      this.globe.show(world.planet, world.cls, world.starSeed, world.planet.index, world.tempK, world.look, world.lone)
      if (key !== this.grounded) {
        if (this.globe.prepareGround(RARE_MAKE_MS)) {
          this.grounded = key
        }
        return false
      }
    }
    if (star !== undefined && world === undefined) {
      if (this.body === null) {
        this.body = this.put(new StarPortrait(this.art))
        return false
      }
      if (!this.body.show(star, realTime)) {
        return false
      }
    } else if (star !== undefined) {
      const fresh = this.sun === null
      this.sun ??= this.put(new StarPortrait(this.part(swarms === undefined ? RARE_SUN_SHARE : TROJAN_PICTURE.sun)), 'rare-sun')
      const whole = this.sun.show(star, realTime)
      if (fresh || !whole) {
        return false
      }
    }
    this.hide(this.globe, world === undefined)
    this.hide(this.body, star === undefined || world !== undefined)
    this.hide(this.sun, star === undefined || world === undefined)
    return true
  }

  /* A step of its globe, whose ground and clouds are made a slice a time. */
  paint(at: number): void {
    this.globe?.frame(0, LIGHT, at)
  }

  private orbit(): TrojanPicture {
    if (this.swarms === null) {
      this.swarms = new TrojanPicture(this.art)
      this.node.classList.add('is-orbit')
      this.node.prepend(this.swarms.canvas)
    }
    return this.swarms
  }

  private put<T extends PlanetPortrait | StarPortrait>(portrait: T, name = ''): T {
    portrait.canvas.removeAttribute('role')
    portrait.canvas.removeAttribute('aria-label')
    portrait.canvas.className = `art ${name}`.trim()
    this.node.append(portrait.canvas)
    return portrait
  }

  private part(share: number): number {
    return 2 * Math.round((this.art * share) / 2)
  }

  private hide(portrait: PlanetPortrait | StarPortrait | null, hidden: boolean): void {
    if (portrait !== null) {
      portrait.canvas.hidden = hidden
    }
  }
}
