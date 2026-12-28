import { arc, line, moved, ring, type Line, type P } from '../../scan/holo/lines'

const at = (all: Line[], x: number, y: number, k: number): Line[] => moved(all, ([a, b, c]): P => [x + a * k, y + b * k, c * k])

/* A little one on two legs, a unit high; `arms`: how far up his hands are. */
const man = (arms: number): Line[] => [
  ...moved([line(0, ...ring(0.2, 0, 12))], ([x, y, z]) => [x, z + 0.78, y]),
  line(0, [0, 0.58, 0], [0, 0.24, 0]),
  line(0, [-0.16, 0, 0], [0, 0.24, 0], [0.16, 0, 0]),
  line(0, [-0.3, 0.45 + arms, 0], [0, 0.5, 0], [0.3, 0.45 + arms, 0]),
]

/* One of those that hunt, from the side, a unit long; its eye shines. */
const hunter = (): Line[] => [
  line(0, [-0.62, 0.5, 0], [-0.4, 0.36, 0], [0.2, 0.4, 0], [0.34, 0.62, 0], [0.4, 0.78, 0], [0.46, 0.62, 0], [0.72, 0.5, 0], [0.62, 0.42, 0], [0.4, 0.4, 0], [0.26, 0.2, 0], [-0.36, 0.2, 0], [-0.42, 0.34, 0]),
  ...[-0.36, -0.24, 0.12, 0.24].map((x) => line(0, [x, 0.22, 0], [x - 0.04, 0, 0])),
  line(2, [0.47, 0.55, 0.02], [0.53, 0.55, 0.02]),
]

/* What the mask does: he goes between two of those that hunt, with ears and eyes like theirs. */
export const maskLines = (): Line[] => [
  ...at(man(0), 0, -0.55, 1.15),
  line(1, [-0.2, 0.5, 0], [-0.24, 0.78, 0], [-0.06, 0.6, 0]),
  line(1, [0.2, 0.5, 0], [0.24, 0.78, 0], [0.06, 0.6, 0]),
  line(2, [-0.12, 0.38, 0.03], [-0.05, 0.34, 0.03]),
  line(2, [0.12, 0.38, 0.03], [0.05, 0.34, 0.03]),
  ...at(hunter(), -0.78, -0.62, 0.62),
  ...at(hunter(), 0.78, -0.62, 0.62),
  line(1, [-1.2, -0.63, 0], [1.2, -0.63, 0]),
]

const wave = (y: number, x0: number, x1: number): Line => line(1, ...arc(14, (t) => [x0 + (x1 - x0) * t, y + Math.sin(t * 19) * 0.04, 0]))

/* What the cloak does: spread out it carries him on the wind over water, from one bank to the other. */
export const cloakLines = (): Line[] => [
  ...at(man(0.22), 0, -0.1, 0.62),
  line(0, ...arc(10, (t) => [t * 1.5 - 0.75, 0.42 + Math.sin(t * Math.PI) * 0.3, 0])),
  line(0, [-0.75, 0.42, 0], [-0.4, 0.34, 0], [0, 0.42, 0], [0.4, 0.34, 0], [0.75, 0.42, 0]),
  ...[-0.36, 0, 0.36].map((x) => line(0, [x, 0.68 - x * x * 0.5, 0], [x * 0.9, 0.36, 0])),
  ...[0.12, 0.34].map((y) => line(2, [-1.25, y, 0], [-0.86, y, 0], [-0.95, y + 0.06, 0])),
  line(1, [-1.2, -0.45, 0], [-0.8, -0.45, 0], [-0.7, -0.62, 0]),
  line(1, [1.2, -0.45, 0], [0.8, -0.45, 0], [0.7, -0.62, 0]),
  wave(-0.62, -0.7, 0.7),
  wave(-0.76, -0.55, 0.55),
]
