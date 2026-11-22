import type { FeedRecord } from '../worker/feed'

export type StarLink = readonly [from: number, to: number]

function remnantOf(r: FeedRecord): number {
  const id = r.extra?.remnantId
  return typeof id === 'number' ? id : -1
}

/* Where each star went when its body id changed, read straight from the feed records of one batch. */
export function remnantLinks(batch: readonly FeedRecord[]): StarLink[] {
  const links: StarLink[] = []
  for (const r of batch) {
    if (r.type === 'starDied' && r.otherId >= 0 && r.otherId !== r.subjectId) {
      links.push([r.subjectId, r.otherId])
    } else if (r.type === 'remnantCollapsed' && r.otherId >= 0 && r.otherId !== r.subjectId) {
      links.push([r.otherId, r.subjectId])
    } else if (r.type === 'starCollision') {
      const heir = remnantOf(r)
      if (heir >= 0) {
        links.push([r.subjectId, heir], [r.otherId, heir])
      }
    }
  }
  return links
}
