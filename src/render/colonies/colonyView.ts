import { whole, type Slices } from '../../surface/slices'
import type { Climate, Surface } from '../../surface/types'
import type { SpriteBuffers } from '../closeGlobeSprite'
import type { Framebuffer } from '../framebuffer'
import { GROWN_STEPS, LIT_STEPS, STEP_DRAWS } from './colonies.constants'
import { ColonyGlow } from './colonyGlow'
import type { ColonyFrame } from './colonyPen'
import type { ColonyLook } from './colonyRule'
import { worldUnder } from './colonyGround'
import { sameSites, siteSlices, sitesLaid, type ColonySite } from './colonySites'
import { stampColony } from './drawColony'

/* The colony one globe shows. It is built up, taken down and lit in small steps over some draws, so nothing jumps, and its stamp moves only when a step is taken: a globe that keeps its picture knows when to draw it again. The first look at a world shows it as it stands. A world that has changed for good, its seas frozen or its land dry, takes its colony down to the first buildings and has it built again as its new ground asks, in the same place where that still carries one. */
export class ColonyView {
  stamp = 0
  private readonly glow = new ColonyGlow()
  private sites: readonly ColonySite[] = []
  private look: ColonyLook | null = null
  private world = Number.NaN
  /* Its world has just come into view. */
  private first = true
  private grown = 0
  private lit = 0
  private wait = 0
  private laying: { on: string; surface: Surface | undefined; slices: Slices<unknown> } | null = null

  /* `locked` is a world that keeps one face to its star. */
  update(surface: Surface, climate: Climate | undefined, look: ColonyLook | null, locked = false): void {
    if (surface.seed !== this.world) {
      this.world = surface.seed
      this.stamp += this.look === null ? 0 : 1
      this.look = null
      this.first = true
    }
    const shown = look ?? this.look
    if (shown === null) {
      this.first = false
      return
    }
    const sites = this.sitesOn(surface, climate, locked) ?? (this.look === null ? null : this.sites)
    if (sites === null) {
      return
    }
    const full = look === null ? 0 : Math.max(1, Math.round(look.grown * GROWN_STEPS))
    const lit = look === null ? 0 : Math.round(look.lit * LIT_STEPS)
    if (this.look === null) {
      this.grown = this.first ? full : 1
      this.lit = lit
      this.first = false
      this.sites = sites
      this.stamp++
    } else if (shown.hue !== this.look.hue || shown.ruined !== this.look.ruined) {
      this.stamp++
    }
    this.look = shown
    const grown = this.rebuilt(sites, full)
    if ((grown === this.grown && lit === this.lit) || ++this.wait < STEP_DRAWS) {
      return
    }
    this.wait = 0
    this.grown += Math.sign(grown - this.grown)
    this.lit += Math.sign(lit - this.lit)
    if (look === null && this.grown === 0) {
      this.look = null
    }
    this.stamp++
  }

  /* The step to go to: on ground that has changed, down to the first buildings, or to none where they must move; there the new ones take over. Under a deck of cloud nothing is seen of it, and it goes with the ground. */
  private rebuilt(sites: readonly ColonySite[], full: number): number {
    if (sites.length === 0) {
      this.stamp += this.sites.length > 0 ? 1 : 0
      this.sites = sites
      this.grown = 0
      return 0
    }
    if (sameSites(sites, this.sites)) {
      this.sites = sites
      return full
    }
    const least = full > 0 && this.sites[0]?.place.cell === sites[0]?.place.cell ? 1 : 0
    if (this.sites.length > 0 && this.grown > least) {
      return least
    }
    this.sites = sites
    this.grown = Math.min(full, 1)
    this.stamp++
    return full
  }

  /* For a picture drawn a single time: the colony as it stands, with nothing left to do. */
  settle(surface: Surface, climate: Climate | undefined, look: ColonyLook | null, locked = false): void {
    if (look !== null) {
      whole(siteSlices(surface, climate, locked))
    }
    this.world = Number.NaN
    this.update(surface, climate, look, locked)
  }

  /* The world's sites; one not laid out yet gets a slice of that a draw, and null until it is done. */
  private sitesOn(surface: Surface, climate: Climate | undefined, locked: boolean): readonly ColonySite[] | null {
    const laid = sitesLaid(surface, climate, locked)
    if (laid !== null) {
      this.laying = null
      return laid
    }
    const world = worldUnder(surface, climate)
    const on = `${world?.frozen}|${locked}`
    if (this.laying === null || this.laying.surface !== world?.surface || this.laying.on !== on) {
      this.laying = { on, surface: world?.surface, slices: siteSlices(surface, climate, locked) }
    }
    this.laying.slices.next()
    return null
  }

  draw(on: Omit<ColonyFrame, 'glow'>): void {
    this.glow.clear()
    if (this.look !== null) {
      stampColony({ ...on, glow: this.glow }, this.sites, { ...this.look, grown: this.grown / GROWN_STEPS, lit: this.lit / LIT_STEPS })
    }
  }

  shine(fb: Framebuffer, buf: SpriteBuffers, ix: number, iy: number): void {
    this.glow.shine(fb, buf, ix, iy)
  }
}
