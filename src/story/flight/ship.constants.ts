/* Pushes, in cells a second squared at zoom 1. */
/* `still` is how soon she stands beside something to lie at. */
export const PUSH = { main: 205, side: 135, brake: 330, still: 2.6 }

/* Her reach for a stone, and how fast the keys turn her: once round in a little over two seconds. */
export const REACH = 6
export const TURN = 2.9
/* Until he first stood on a ground a key that turns her off her right course does so gently at first: this share of it, and all of it only when it was held for `whole` seconds. */
export const GENTLE = { from: 0.15, whole: 5 } as const

/* How fast she goes where: `engine` is what her plain engine would come to by itself, `open` cells a second far from everything, `near` within `close` cells of a world's rim, and by `more` faster with each cell further off. The sun is wide and seen from afar, so `sun` times that; what she only passes, sent elsewhere, `past` times; among stones no more than `stones`. A burn helps less near a world, by `burn` there. What is too fast for the place dies away by `eases` a second, and less while she burns. */
export const GAIT = { engine: 350, open: 280, near: 118, close: 150, more: 0.62, sun: 1.7, past: 1.45, stones: 170, burn: 0.45, eases: 1.9 }

/* She flies herself: the plain pace, how gently she runs out, and the berth she gives the sun, in its radii. There is so many cells from the goal, on a small world this share of its radius; and she is sent no nearer to a world's rim than `disc`, for past it she would be carried off again. What she comes no nearer to for `gives` seconds she lets be. The last steps are `small`, and firmer where she is to go right up to a thing. Beside a world she starts with only `gently` of her push. */
export const COURSE = { fast: 430, slowing: 165, berth: 2.4, far: 640, deep: 730, carried: 8, reached: 34, slow: 45, there: 5, onto: 0.15, disc: 0.88, gives: 16, small: 0.045, close: 0.4, gently: 0.6 }

/* What of her can be hurt, each by itself: 1 is whole, 0 as bad as it gets. Even then she limps on. */
export const PARTS = ['engine', 'fins', 'window', 'legs'] as const

/* What the burst left of her, 0 to 1 each. */
export const START = { fuel: 0.52, air: 0.24, parts: { engine: 0.5, fins: 0.74, window: 0.7, legs: 0.9 } }

/* Seconds: a full tank at the plain engine, a full breath of air. */
export const LAST = { tank: 430, breath: 520 }

/* What she drinks in a second: from gas while she hangs over it and by so much more the faster she goes, up to a pace; and from the heat of a sun. */
export const SIP = { still: 0.018, going: 0.05, pace: 150, sun: 0.07, hot: 0.05 } as const

/* On her way through space she burns and breathes by so much less than on a ground: the ways between the worlds are long. `first`: his share of her air on a ground while he mends her for the first time, so that what the burst left lasts until she is whole. */
export const THRIFT = { burn: 0.74, breath: 0.76, first: 0.15 }

/* A part above this counts as whole. */
export const SOUND = 0.96

/* The size of her at zoom 1, in cells of a picture 450 high. */
export const LENGTH = 17
/* How long she is seen beside something she lies at: as one sees her who stands there. */
export const BESIDE = 84
export const HIGH = 450

/* A heart is kept for later while fuel and air are both over `full`, a box of tools while every part is sound; it does its work by itself under `empty` or `broken`, and the next one waits so many seconds. */
export const SPARE = { full: 0.6, empty: 0.12, broken: 0.45, goesS: 1.6 } as const
