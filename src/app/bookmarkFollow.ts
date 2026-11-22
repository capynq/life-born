import type { FeedRecord } from '../worker/feed'

export type StarLink = readonly [from: number, to: number]

function remnantOf(r: FeedRecord): number {
  const id = r.extra?.remnantId
  return typeof id === 'number' ? id : -1
}

/* Where each star went when its body id changed, read straight from the feed records of one batch. In a collision only the star that kept its name moves on: the other one ended. */
export function remnantLinks(batch: readonly FeedRecord[]): StarLink[] {
  const links: StarLink[] = []
  for (const r of batch) {
    if (r.type === 'starDied' && r.otherId >= 0 && r.otherId !== r.subjectId) {
      links.push([r.subjectId, r.otherId])
    } else if (r.type === 'remnantCollapsed' && r.otherId >= 0 && r.otherId !== r.subjectId) {
      links.push([r.otherId, r.subjectId])
    } else if (r.type === 'starCollision') {
      const heir = remnantOf(r)
      const winner = r.names?.winner
      if (heir >= 0 && winner !== 'other') {
        links.push([r.subjectId, heir])
      }
      if (heir >= 0 && winner !== 'subject') {
        links.push([r.otherId, heir])
      }
    }
  }
  return links
}
