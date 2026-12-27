import type { Hands } from '../hands'
import { isStrewn } from './strewn'

/* Whatever he was at is over, and what was on its way to her is there. */
function rest(h: Hands): void {
  h.stow()
  for (const { item } of h.loose.sent.splice(0)) {
    h.hold.keep(item)
  }
  h.drop()
  h.palm.clear()
  h.answerers.clear()
  h.nearby.clear()
}

/* Another world: what was not welded yet goes back into her hold, with all that is hers and lies about. */
export function quit(h: Hands): void {
  const { spots, loose, left, hold } = h
  rest(h)
  h.rod.clear()
  for (const k of [...loose.astray, ...left.gather()]) {
    hold.keep(k)
  }
  spots.seams.splice(0).forEach((k) => hold.undo(k))
}

/* She flies on over the edge of the ground: what he set down stays there, and the seams she wears come with her. */
export function pass(h: Hands): void {
  const { key, things } = h.bench.yard
  rest(h)
  if (key !== null) {
    things.filter((k) => k.air !== null && isStrewn(k.id)).forEach((k) => h.bench.finds.back(key, k))
    h.left.keep(key.spot, things)
  }
}
