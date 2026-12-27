import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Beast } from '../../beasts/herd/beast'
import type { Cell, Here, Standing } from '../../land/here'
import { DEN } from '../hunters.constants'
import type { Hunters } from '../hunters'
import { glowWatch, standingWatch } from './brands'
import { paintPaws, standingDen } from './den'
import { paintEyes } from './eyes'
import { standingGrass } from './grass'

/* All that is to be seen of the hunters but themselves: they are painted with the beasts. */
export function underHunters(p: Screen, here: Here, { pack }: Hunters): void {
  if (pack !== null) {
    paintPaws(p, here, pack, DEN.fades)
  }
}

export function standingHunters(p: Screen, here: Here, hunters: Hunters, dust: RGB): Standing[] {
  const { ground } = here
  const { pack, beasts, watch, t } = hunters
  const watches = standingWatch(p, here, watch.brands, t)
  return pack === null || ground === null ? watches : [...standingDen(p, here, pack, dust, ground.sun), ...beasts.flatMap((k) => standingGrass(p, here, k, t, hunters.windsOf(k))), ...watches]
}

/* Over the night: what shines in it. */
export function shineHunters(p: Screen, here: Here, hunters: Hunters, him: Cell | null, hidden: ReadonlySet<Beast>): void {
  const { pack, evening: { dark }, watch, t } = hunters
  if (dark <= 0) {
    return
  }
  glowWatch(p, here, watch.brands, dark, t)
  if (pack === null) {
    return
  }
  for (const who of pack.beasts.filter((k) => !hidden.has(k))) {
    paintEyes(p, here, who, pack.kin.eyes, { dark, him, winds: hunters.windsOf(who), comes: hunters.near === who, t })
  }
}
