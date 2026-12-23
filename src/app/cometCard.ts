import type { ImpactItem } from '../render/impactTypes'
import type { InfoCard } from '../ui/infoCard'
import { cometCardLines } from '../ui/cometText'
import { fallPath } from '../ui/lifePath'

/* The card of a selected comet (LB-129 P2) in the star card's layout: its lines, its picture drawn by drawCometBody, and the compact card while its close-up is shown. No bookmark, no strip, no hand: a comet is not a world. */
export function showCometCard(card: InfoCard, item: ImpactItem, targetName: string, following: boolean, inClose: boolean): void {
  card.setKind('comet')
  card.setBookmarked(false)
  card.show(cometCardLines({ targetName, sizeKm: item.sizeKm, years: item.years, shielded: item.shielded, tier: item.tier }), following, false)
  card.setPath(fallPath(targetName, item.shielded, card.target.canvas))
  card.setSystem(undefined, null)
  card.setSelfClose(inClose)
  card.setStarPortrait({ kind: 'comet', radius: 0, comet: { key: item.key, shape: item.shape, sizeKm: item.sizeKm, rAU: item.rAU, tailX: item.tx, tailY: item.ty, tier: item.tier } })
}
