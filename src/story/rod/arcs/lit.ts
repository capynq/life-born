import { smooth } from '../../base/math'
import { BOLT } from '../rod.constants'

/* How bright the light of a crack is, `t` of its time gone: at once whole and dying away; for calm eyes it comes and goes like a breath. */
export const litAt = (t: number, calm: boolean): number => (calm ? smooth(0, BOLT.breath, t) * (1 - smooth(BOLT.breath, 1, t)) : 1 - t)
