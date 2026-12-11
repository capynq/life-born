import { iconUrl } from '../ui/civIcons'
import { eraIconUrl, eraName } from '../ui/worldIcons'
import type { WorldMap } from '../render/worldMap'
import { SNAP, WORLD } from '../systems/world/config'
import type { Snapshot } from '../systems/world/types'
import type { ChainLink } from './worldChain'
import { sinceText } from './worldTimeText'

/* The earlier peoples of a world, as the watch strip shows them before the current one (LB-132 slice B): per people, its name and one picture per era it had (its era snapshots and its end; keyframes, falls and land changes are not eras), each pointing at its snapshot so a click opens the look-back there. Built from the chain and the snapshot answers; a people whose answer has not come has no pictures yet. */
export interface EarlierEra {
  key: string
  civ: number
  /* The snapshot's index in that civ's answer. */
  index: number
  icon: string
  tip: string
}

export interface EarlierPeople {
  civ: number
  name: string
  tip: string
  eras: EarlierEra[]
  /* The picture a click opens: their last era (their height), else their end; null before the answer comes. */
  peak: EarlierEra | null
  /* Where the next people begins, after this one. */
  nextTip: string
  /* Their height's era picture in grey, empty before the answer comes. */
  peakIcon: string
  /* Their shield, in the ended grey (set by the strip). */
  emblem?: string
}

/* The most recent earlier peoples the strip shows (the page keeps an answer for each). */
export const EARLIER_MAX = 8

const whenText = (year: number, founded: number): string => (Number.isFinite(founded) ? ` · ${sinceText(year - founded)} after their minds` : '')

export function earlierOf(links: readonly ChainLink[], snapsOf: (civ: number) => readonly Snapshot[] | null, now = ''): EarlierPeople[] {
  return links.slice(-EARLIER_MAX).map((link, k, shown) => {
    const eras: EarlierEra[] = []
    const snaps = snapsOf(link.civ) ?? []
    snaps.forEach((snap, index) => {
      if (snap.kind === SNAP.era || snap.kind === SNAP.end) {
        const word = snap.kind === SNAP.end ? 'The end' : eraName(snap.era)
        eras.push({ key: `${link.civ}:${index}`, civ: link.civ, index, icon: snap.kind === SNAP.end ? iconUrl('ended') : eraIconUrl(snap.era), tip: `The ${link.name}: ${word}${whenText(snap.year, link.founded)}` })
      }
    })
    const lived = Number.isFinite(link.founded) && link.ended >= link.founded ? `lived here ${sinceText(link.ended - link.founded)}` : 'lived here before'
    let peak: EarlierEra | null = eras.at(-1) ?? null
    let height = ''
    let peakIcon = ''
    for (let e = eras.length - 1; e >= 0; e--) {
      const snap = snaps[eras[e].index]
      if (snap.kind === SNAP.era) {
        peak = eras[e]
        height = `, up to ${eraName(snap.era)}`
        peakIcon = eraIconUrl(snap.era, true)
        break
      }
    }
    const next = shown[k + 1]?.name ?? now
    return { civ: link.civ, name: link.name, tip: `The ${link.name} ${lived}${height}`, eras, peak, peakIcon, nextTip: next === '' ? `After the ${link.name}, others` : `After the ${link.name}, the ${next}` }
  })
}

/* The map a look-back at `civ`'s snapshot stands on, in place of the watched world's map: that map's seed and today's land, but this civ's number, and the colours of countries as a stand-in (the page holds the country table of the watched record only, and an ended record cut down to its log has none, so a past people's borders take the palette slot of their id). */
export function pastNow(now: WorldMap, civ: number): WorldMap {
  if (now.civ === civ && now.countries.length > 0) {
    return now
  }
  const colour = new Uint8Array(256)
  for (let id = 0; id < colour.length; id++) {
    colour[id] = id % WORLD.palette
  }
  return { ...now, civ, colour, countries: [] }
}
