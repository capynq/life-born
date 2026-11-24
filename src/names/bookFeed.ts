import { systemOfStar } from '../systems/seed'
import type { FeedRecord } from '../worker/feed'
import type { BookState } from './bookState'
import type { BookChange, BookContext } from './bookTypes'
import { adoptedOf } from './bookHelpers'
import { baseOfBody, holeLabel, nameOfBody, recordOfBody } from './bookRegistry'
import { planetRef } from './bodyNames'
import { onBorn, onCollapsed, onCollision, onDied } from './bookDeaths'
import { onCapture, onHolesMerged, onNova, onPairBroken } from './bookAbsorbs'

export function onFeed(s: BookState, r: FeedRecord, ctx: BookContext, out: BookChange[]): void {
  switch (r.type) {
    case 'starBorn':
      onBorn(s, r)
      return
    case 'starDied':
      onDied(s, r, out)
      return
    case 'starCollision':
      onCollision(s, r, out)
      return
    case 'blackHoleCapture':
      onCapture(s, r, ctx, out)
      return
    case 'holesMerged':
      onHolesMerged(s, r, out)
      return
    case 'nova':
      onNova(s, r, out)
      return
    case 'remnantCollapsed':
      onCollapsed(s, r, out)
      return
    case 'typeIa':
      s.typeIaPending.add(r.subjectId)
      r.names = { subject: nameOfBody(s, r.subjectId), adopted: adoptedOf(recordOfBody(s, r.subjectId)) }
      return
    case 'pairBroken':
      onPairBroken(s, r, ctx, out)
      return
    case 'planetStripped': {
      const subject = hostName(s, r.subjectId, ctx)
      r.names = { subject, planet: subject === undefined ? undefined : planetNameOf(s, r.subjectId, r.value, subject), adopted: hostAdopted(s, r.subjectId, ctx) }
      return
    }
    case 'blackHoleJet':
      r.names = { hole: holeLabel(s, r.subjectId, ctx) }
      return
    case 'rogueAbsorbed':
      r.names = { other: nameOfBody(s, r.otherId) }
      return
    default:
      return
  }
}

function planetNameOf(s: BookState, sysId: number, index: number, base: string): string | undefined {
  const given = s.bodies.get(planetRef(sysId, index))
  if (given !== undefined) {
    return given
  }
  const spec = systemOfStar(s.seed, sysId).planets[index]
  if (spec === undefined) {
    return undefined
  }
  const cut = spec.name.lastIndexOf(' ')
  return `${base} ${cut < 0 ? spec.name : spec.name.slice(cut + 1)}`
}

function hostAdopted(s: BookState, sysId: number, ctx: BookContext): number | undefined {
  const host = ctx.hostOfSystem(sysId)
  return adoptedOf(host === undefined ? s.byKey.get(sysId) : recordOfBody(s, host))
}

function hostName(s: BookState, sysId: number, ctx: BookContext): string | undefined {
  const host = ctx.hostOfSystem(sysId)
  if (host !== undefined) {
    const name = baseOfBody(s, host)
    if (name !== undefined) {
      return name
    }
  }
  const rec = s.byKey.get(sysId)
  return rec === undefined ? undefined : rec.given ?? rec.auto
}
