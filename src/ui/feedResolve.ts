import { HOST_KINDS } from '../features/planetSystems/types'
import type { FeedSubject, FeedWorld, FeedEntry } from './feedTypes'

export interface Resolution {
  present: boolean
  starId?: number | undefined
  x?: number | undefined
  y?: number | undefined
}

function bodyResolution(id: number, w: FeedWorld): Resolution {
  const b = w.bodyAt(id)
  return b === undefined ? { present: false } : { present: true, starId: id, x: b.x, y: b.y }
}

export function resolveSubject(subject: FeedSubject, w: FeedWorld): Resolution {
  switch (subject.kind) {
    case 'none':
      return { present: false }
    case 'galaxy': {
      const at = subject.uid === undefined ? undefined : w.galaxyAt(subject.uid)
      return at === undefined ? { present: false } : { present: true, x: at.x, y: at.y }
    }
    case 'star':
    case 'rogue':
      return bodyResolution(subject.id, w)
    case 'system':
    case 'planet': {
      const host = w.hostStarOf(subject.sysId ?? subject.id)
      if (host === undefined) {
        return { present: false }
      }
      const at = bodyResolution(host, w)
      const gone = subject.kind === 'planet' && subject.planetIndex !== undefined && w.planetThere?.(host, subject.planetIndex) === false
      return gone ? { ...at, present: false } : at
    }
  }
}

export function refreshEntry(entry: FeedEntry, w: FeedWorld): Resolution {
  if (entry.subject.kind === 'none') {
    return { present: false }
  }
  const r = resolveSubject(entry.subject, w)
  entry.gone = !r.present
  if (r.x !== undefined && r.y !== undefined) {
    entry.lastX = r.x
    entry.lastY = r.y
    entry.lastT = w.now()
  }
  return r
}

export interface StarColumns {
  count: number
  kind: ArrayLike<number>
  id: ArrayLike<number>
  sysId: ArrayLike<number>
}

export function findHostStar(cols: StarColumns, sysId: number): number | undefined {
  let fallback: number | undefined
  for (let i = 0; i < cols.count; i++) {
    if (!HOST_KINDS.includes(cols.kind[i])) {
      continue
    }
    if (cols.sysId[i] === sysId) {
      return cols.id[i]
    }
    if (fallback === undefined && cols.id[i] === sysId) {
      fallback = cols.id[i]
    }
  }
  return fallback
}
