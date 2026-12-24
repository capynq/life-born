import { say, type Message } from '../../ui/messages'
import { rareOnceKey, type OnceKeys } from '../../ui/onceKeys'
import { RARE_KIND_WORDS, type RareKind } from '../../ui/rareKinds.constants'
import { FIRST_EVERY_S } from './rare.constants'
import type { RareBody } from './rareKinds'

export interface RareFirst {
  kind: RareKind
  body: RareBody
  message: Message
}

/* One toast for the first of each kind of rare thing a universe has, never two close together; what was told is kept with the other firsts. */
export class RareFirsts {
  private toldAt = Number.NEGATIVE_INFINITY

  constructor(private readonly onces: Pick<OnceKeys, 'has' | 'add'>) {}

  next(kinds: readonly RareKind[], of: (kind: RareKind) => readonly RareBody[], nearest: (bodies: readonly RareBody[]) => RareBody | null, realTime: number): RareFirst | null {
    if (realTime - this.toldAt < FIRST_EVERY_S) {
      return null
    }
    for (const kind of kinds) {
      if (this.onces.has(rareOnceKey(kind))) {
        continue
      }
      const body = nearest(of(kind))
      if (body !== null) {
        this.toldAt = realTime
        this.onces.add(rareOnceKey(kind))
        return { kind, body, message: say('firstRare', RARE_KIND_WORDS[kind].first) }
      }
    }
    return null
  }
}
