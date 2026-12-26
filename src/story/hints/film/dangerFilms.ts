import { smooth } from '../../base/math'
import { STEAM } from '../../danger/danger.constants'
import { paintLump } from '../../danger/view/paintRock'
import type { Palm } from '../../glove/palm'
import { paintGlove } from '../../glove/paintGlove'
import { paintWave } from '../../glove/paintWaves'
import type { Wave } from '../../glove/wave'
import type { Bench } from '../../hands/bench'
import type { Here } from '../../land/here'
import { paintFlame } from '../../village/folk/fires'
import { borne, gladness, ground, hut } from './cast'
import { BORNE, hero } from './figures'
import type { Film } from './films'
import type { Stage } from './stage'

/* The stage as a ground: flat, and seen from its corner. */
const FLAT = { x: (v: number) => v, flat: (v: number) => v, height: (col: number, row: number) => 0 * col * row } as Here

const HIM = { x: 13, y: 36 } as const
const HOME = { x: 43, y: 37 } as const
/* Where the falling rock comes from, where the push meets it, and where it goes then. */
const ROCK = { from: { x: 32, y: -5 }, met: { x: 40, y: 15 }, to: { x: 78, y: -16 }, r: 4 } as const
const PALM = { x: HIM.x + 7, y: HIM.y - 14 } as const
const MEETS = 0.58

function rock(k: Stage): void {
  const struck = k.f >= MEETS
  const [a, b] = struck ? [ROCK.met, ROCK.to] : [ROCK.from, ROCK.met]
  const f = struck ? smooth(0, 1, (k.f - MEETS) / 0.3 + 0.12) : k.f / MEETS
  const far = Math.hypot(b.x - a.x, b.y - a.y)
  paintLump(k.s, { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ux: (a.x - b.x) / far, uy: (a.y - b.y) / far, r: ROCK.r, long: 3.4 }, k.t)
}

/* The light in his palm, and the bow of air that leaves it. */
function push(k: Stage): void {
  const [dx, dy] = [ROCK.met.x - PALM.x, ROCK.met.y - PALM.y]
  const far = Math.hypot(dx, dy)
  const dir = { x: dx / far, y: dy / far }
  const share = k.f < 0.5 ? k.at(0.3, 0.46) : 0
  paintGlove(k.s, { worn: true, share, recoil: k.f < 0.5 ? 0 : 1 - k.at(0.5, 0.64), t: k.t, dir } as Palm, { here: FLAT, pilot: { col: HIM.x, row: HIM.y, face: 'side', left: false, climb: 0, laden: false } } as Bench)
  const gone = ((k.f - 0.49) / (MEETS - 0.49)) * far
  if (gone > 0 && gone < far * 1.7) {
    paintWave(k.s, { x: PALM.x + dir.x * gone, y: PALM.y + dir.y * gone, ux: dir.x, uy: dir.y, gone: gone * 0.4, far: far * 0.4, share: 0 } as Wave, FLAT)
  }
}

/* The flames on a hut that stands there, `much` of them. */
export function blaze({ s, t }: Stage, at: { x: number; y: number }, much: number): void {
  s.glow(at.x, at.y - 6, 20, [255, 150, 60], 0.6 * much, 5)
  for (const [n, [i, high]] of [[-4, 6], [0, 10], [4, 7]].entries()) {
    paintFlame(at.x + i, at.y - 9 + Math.abs(i) / 2, 2.6 * much, high * much, t + n * 1.7, n * 7 + 3, (x, y, c) => s.ink(x, y, c))
  }
}

function steam({ s }: Stage, f: number): void {
  for (let k = 0; k < 9; k++) {
    const up = f * (10 + (k % 3) * 7)
    s.disc(HOME.x + (k - 4) * (1.2 + f), HOME.y - 6 - up, 1.5 + f * 3, STEAM, 0.55 * (1 - f))
  }
}

/* The burning rock over a village, and the house that burns. */
export const DANGER: Record<'fling' | 'douse', Film> = {
  fling: { lasts: 3.4, down: [0.3, 0.48], still: [0.42, 0.68], play: (k) => {
    ground(k)
    hut(k, HOME.x, HOME.y)
    hero(k, HIM.x, HIM.y)
    rock(k)
    push(k)
    gladness(k, HOME.x, HOME.y - 5, (k.f - 0.72) / 0.26)
    k.hand(ROCK.met.x, ROCK.met.y - 3)
  } },

  douse: { lasts: 3.4, down: [0.26, 0.38], still: [0.2, 0.74], play: (k) => {
    const f = k.at(0.36, 0.6)
    const out = k.at(0.6, 0.68)
    const top = { x: HOME.x, y: HOME.y - 8 }
    ground(k)
    hut(k, HOME.x, HOME.y)
    if (out < 1) {
      blaze(k, HOME, 1 - out)
    }
    if (f === 1) {
      steam(k, (k.f - 0.6) / 0.4)
    }
    hero(k, HIM.x, HIM.y, { arms: f === 0 })
    if (f < 1) {
      borne(k, k.load, HIM.x + (top.x - HIM.x) * f, HIM.y - BORNE + (top.y - HIM.y + BORNE) * f - Math.sin(f * Math.PI) * 6)
    }
    gladness(k, HOME.x, HOME.y - 5, (k.f - 0.72) / 0.26)
    k.hand(top.x, top.y + 3)
  } },
}
