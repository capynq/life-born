import { mix, type RGB } from './math'

/* A colour on the way from one to the other, `f` 0 to 1, and how bright it is. */
export const between = (a: RGB, b: RGB, f: number, much = 1): RGB => [mix(a[0], b[0], f) * much, mix(a[1], b[1], f) * much, mix(a[2], b[2], f) * much]
