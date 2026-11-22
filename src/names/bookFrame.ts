import { Flag, Kind } from '../sim/bodies'
import type { BookState } from './bookState'
import type { BookChange, BookContext, NameFrame } from './bookTypes'
import { addStory, displayName, HOLE_CENTRAL, LOST_AFTER_MS, STAR_LIKE, type At } from './bookHelpers'
import { ensure } from './bookRegistry'
import { closeRecord } from './bookDeaths'

export function observeFrame(s: BookState, frame: NameFrame, nowMs: number, ctx: BookContext): BookChange[] {
  const out: BookChange[] = []
  const present = new Set<number>()
  for (let i = 0; i < frame.count; i++) {
    const id = frame.id[i]
    present.add(id)
    const kind = frame.kind[i]
    if (!STAR_LIKE.has(kind)) {
      continue
    }
    if (frame.pairStage !== undefined) {
      if (frame.pairStage[i] > 0) {
        s.pairBodies.add(id)
      } else {
        s.pairBodies.delete(id)
      }
    }
    const x = frame.x?.[i] ?? 0
    const y = frame.y?.[i] ?? 0
    const rec = ensure(s, id, frame.time, x, y)
    if (rec.adoptedAt !== undefined) {
      s.lastSeen.set(id, { x, y })
    }
    const at: At = { time: frame.time, x, y }
    if ((frame.flags[i] & Flag.Giant) !== 0 && rec.adoptedAt !== undefined && rec.wasGiant !== true) {
      rec.wasGiant = true
      addStory(rec, 'giant', `${displayName(rec)} swelled into a red giant`, at, out)
    }
    if (kind === Kind.BlackHole && HOLE_CENTRAL.has(frame.holeState[i]) && rec.adoptedAt !== undefined && rec.wasHeart !== true) {
      rec.wasHeart = true
      const title = ctx.heartTitleOf(id)
      const text = title === null ? `${displayName(rec)} settled at the centre` : `${displayName(rec)} is now the ${title}`
      addStory(rec, 'heart', text, at, out)
    }
  }
  sweepMissing(s, present, frame.time, nowMs, out)
  return out
}

function sweepMissing(s: BookState, present: ReadonlySet<number>, time: number, nowMs: number, out: BookChange[]): void {
  for (const [body, key] of [...s.byBody]) {
    if (present.has(body)) {
      s.missingSince.delete(body)
      continue
    }
    const since = s.missingSince.get(body)
    if (since === undefined) {
      s.missingSince.set(body, nowMs)
      continue
    }
    if (nowMs - since < LOST_AFTER_MS) {
      continue
    }
    s.missingSince.delete(body)
    const rec = s.byKey.get(key)
    if (rec === undefined) {
      continue
    }
    const at = s.lastSeen.get(body) ?? { x: 0, y: 0 }
    if (s.typeIaPending.delete(body)) {
      closeRecord(s, rec, 'typeIa', `${displayName(rec)} exploded as a white dwarf supernova`, { time, ...at }, out)
      continue
    }
    closeRecord(s, rec, 'lost', `${displayName(rec)} was lost from view`, { time, ...at }, out)
  }
}
