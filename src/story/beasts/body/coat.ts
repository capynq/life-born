import { hash } from '../../base/math'
import type { Mark } from '../../land/near/figure/puppet'
import type { Stuff } from '../../land/near/figure/stuff'
import type { Kind } from './kind'
import { COAT } from './body.constants'

/* Round marks strewn over a hide: one in each field of a grid, not all as large, some missing. */
function strewn(seed: number, a: number, b: number, many: number): boolean {
  const [i, j] = [Math.floor(a), Math.floor(b)]
  const n = i * 31 + j * 57 + seed
  const dx = a - i - 0.3 - hash(n, 3) * 0.4
  const dy = b - j - 0.3 - hash(n, 5) * 0.4
  return hash(n, 7) < many && dx * dx + dy * dy < COAT.spot * (0.5 + hash(n, 9))
}

/* What is seen on the hide of its trunk: a light belly and the marks of its kind. (c, n) is where it looks. */
export function hideOf({ coat, seed, stuffs: { belly, mark } }: Kind, c: number, n: number): Mark {
  const off = hash(seed, 61)
  return (x, u, d, _at, along) => {
    const side = x * n - d * c
    if (u < COAT.belly) {
      return belly
    }
    if (coat === 'bands') {
      return Math.sin((along * COAT.bands + off + u * 0.12) * Math.PI * 2) > COAT.band && u > COAT.belly + 0.25 ? mark : null
    }
    if (coat === 'saddle') {
      return u > COAT.saddle + Math.abs(along - 0.5) * 0.7 + Math.sin(along * 17 + off * 9) * 0.1 ? mark : null
    }
    const round = Math.atan2(u, side)
    if (coat === 'spots') {
      return strewn(seed & 0xffff, along * 6 + 9, round * 1.9 + 9, 0.8) ? mark : null
    }
    return coat === 'patches' && strewn(seed & 0xfff, along * 2.1 + 9 + off, round * 0.9 + 9, 0.85) ? mark : null
  }
}

/* A shell in plates: lines between them, and a rim. */
export function platesOf({ seed, stuffs: { coat, shell, hoof, horn } }: Kind, c: number, n: number): Mark {
  const many = 5 + Math.floor(hash(seed, 67) * 3)
  return (x, u, d): Stuff => {
    if (u < COAT.rim) {
      return u < COAT.under ? coat : horn
    }
    const round = Math.atan2(x * n - d * c, x * c + d * n) / (Math.PI * 2) + 0.5
    const ring = u > COAT.top ? 0 : 1
    const across = Math.abs(((round * many * (ring === 0 ? 0.5 : 1) + ring * 0.5) % 1) - 0.5)
    return across > 0.5 - COAT.seam || Math.abs(u - COAT.top) < COAT.seam * 0.7 ? hoof : shell
  }
}
