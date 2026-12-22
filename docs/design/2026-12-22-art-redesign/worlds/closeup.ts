import { newFb, finish } from './lib'
import { crop } from './png'
import { drawSystem2 } from './sys2'
import { drawSystem } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/planetSystem'
import { systemOfStar } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems'
/* the ringed giant and its neighbours, x9, cut from the same 180 x 180 system panel */
export function closePair(x: number, y: number, h: number, grow: number) { const sp = systemOfStar(5, 202, 14 as never), a = newFb(180, 180), b = newFb(180, 180); drawSystem(a, 90, 90, 105, sp, 14, 40, { emissive: true }); drawSystem2(b, 90, 90, 105, sp, 14, 40, 202, grow); return [a, b].map((f) => crop(finish(f, 9), x * 9, y * 9, 540, h * 9)) }
