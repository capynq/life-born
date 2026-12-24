import { smoothstep } from '../flight'
import { shipPx } from '../ships/shipSize'
import { PURPOSE } from '../ships/ships.constants'
import { shownOver } from '../stations/stationSize'
import { EASE_S, WARSHIP_SHARE } from './guard.constants'
import { shellReach } from './guardOrbit'
import { anyLeft, type GuardShip, type GuardSite } from './guardRule'

/* A warship's drawn length over a world drawn `r` in radius: the one size rule of the guard and its wrecks. It grows with all craft, is never long beside its world, comes in with the stations and never falls on the way in. */
export const warshipPx = (zoom: number, r: number): number => Math.min(shipPx(PURPOSE.warship, zoom), r * WARSHIP_SHARE) * shownOver(r)

/* How far a ship has come, 0 to 1, and gone again. */
export const presence = (s: Pick<GuardShip, 'came' | 'left'>, clock: number): number => smoothstep((clock - s.came) / EASE_S) * smoothstep((s.left - clock) / EASE_S + 1)

/* The reaches, in world radii, a name is placed from so that no ship or wreck of the site comes under it; null when nothing is left there. `place` is the site's own seed. */
export function siteReach(site: GuardSite, place: number, year: number): { up: number; side: number } | null {
  const wrecks = site.wrecks.filter((w) => anyLeft(place, w, year))
  if (site.ships.length === 0 && wrecks.length === 0) {
    return null
  }
  const half = WARSHIP_SHARE / 2
  let up = 1
  let side = 1
  for (const foe of [false, true]) {
    if (site.ships.some((s) => s.foe === foe) || wrecks.some((w) => w.foe === foe)) {
      const far = shellReach(foe)
      up = Math.max(up, far.up + half)
      side = Math.max(side, far.side + half)
    }
  }
  return { up, side }
}
