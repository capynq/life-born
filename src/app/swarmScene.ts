import type { HueBook } from '../render/civHues'
import { CIV_HUES, HUE_ORDER } from '../render/civInk'
import type { HomeRing } from '../render/territoryScene'
import { STAGE } from '../systems/civ/config'
import type { CivBook } from './civBook'
import type { SwarmIndex } from './civSwarms'

/* A civ's hue, or a fixed one from its id while the map has given it none (as its globe does, CivLooks). */
export function hueOrFixed(hues: Pick<HueBook, 'hueOf'>, civ: number): number {
  const hue = hues.hueOf(civ)
  return hue >= 0 ? hue : HUE_ORDER[civ % CIV_HUES]
}

/* What the system view's megastructures need from the civ tables (W5, design 11.3 and 11.5): the hue of each civ that holds a swarm, and each live home world's ring by its host star. Rebuilt only when the tables, the swarms or the hues change. A civ the map has given no hue yet wears a fixed one from its id, as its globe does (CivLooks). */
export class SwarmScene {
  readonly hues = new Map<number, number>()
  readonly rings = new Map<number, HomeRing[]>()
  private key = ''

  sync(book: Pick<CivBook, 'civs' | 'rev'>, swarms: Pick<SwarmIndex, 'byHost' | 'rev'>, hues: Pick<HueBook, 'hueOf' | 'changes' | 'size'>): void {
    const key = `${book.rev}|${swarms.rev}|${hues.changes}|${hues.size}`
    if (key === this.key) {
      return
    }
    this.key = key
    this.hues.clear()
    this.rings.clear()
    const hueOf = (civ: number): number => hueOrFixed(hues, civ)
    for (const mark of swarms.byHost.values()) {
      if (mark.civ >= 0 && !this.hues.has(mark.civ)) {
        this.hues.set(mark.civ, hueOf(mark.civ))
      }
    }
    for (const info of book.civs.values()) {
      if (!(info.ring > 0) || info.homeHost < 0 || info.slot < 0 || info.stage === STAGE.ended) {
        continue
      }
      const ring: HomeRing = { slot: info.slot, ring: Math.min(1, info.ring), hue: hueOf(info.id) }
      const here = this.rings.get(info.homeHost)
      if (here === undefined) {
        this.rings.set(info.homeHost, [ring])
      } else {
        here.push(ring)
      }
    }
  }
}
