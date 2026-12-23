import { edgeInk, fillInk, MAP_INK, routeInk, washInk } from '../../render/civInk'
import { bayer, rampIndex } from '../../render/dither'
import { C } from '../../render/palette'
import { chance, SCENE_ART, type SceneBrush } from './brush'
import type { SceneSubject } from './look'
import { WARM_HEART } from './skyScenes'

type Scene = (b: SceneBrush, s: SceneSubject) => void

/* A people's inks, dark to light: its hue on the map, or greys when the row knows none. */
const UNKNOWN = [C.slate, C.steel, C.haze, C.white] as const
const inksOf = (hue: number | undefined): readonly number[] => (hue === undefined ? UNKNOWN : [washInk(hue), fillInk(hue), routeInk(hue), edgeInk(hue)])

const SHALLOWS = [C.oceanMid, C.ocean, C.oceanShallow, C.ice] as const
const DEEPS = [C.ocean, C.oceanMid, C.oceanDeep] as const

const life: Scene = (b, s) => {
  b.each((x, y) => b.dot(x, y, y < 6 ? rampIndex(SHALLOWS, 1 - y / 6, x, y) : rampIndex(DEEPS, (y - 6) / 14, x, y)))
  for (const x of [3, 9, 15]) {
    b.line(x + 3, 6, x - 1, 15, C.oceanShallow, 0.4)
  }
  for (let k = 0; k < 4; k++) {
    const x = 3 + (k % 2) * 9 + chance(s.seed, k) * 4
    const y = 8 + (k >> 1) * 6 + chance(s.seed, k + 5) * 2
    b.ball(x, y, k === 1 ? 3.3 : 2.4, [C.forest, C.grass, C.sulfur, C.sulfur], -0.5, -0.6, 0.4)
    b.dot(x, y, C.violet)
  }
}

const FIRE = ['..y..', '..yy.', '.yoy.', 'yowoy', 'owwwo', '.owo.', 'bbrbb'] as const
const FIRE_INKS = { y: C.starYellow, o: C.starOrange, w: C.white, r: C.starRed, b: C.darkRock }
const SITTER = ['.kk.', '.kk.', '..l.', '.kkl', 'kkkl', 'kkll', '.kkl', 'kkkl'] as const
const FACING = SITTER.map((row) => [...row].reverse().join(''))
const SITTER_INKS = { k: C.abyss, l: C.peach }

const minds: Scene = (b, s) => {
  b.ground([C.deep, C.deep, C.indigo, C.plum], (_, y) => y / 17)
  for (let k = 0; k < 9; k++) {
    b.dot(Math.floor(chance(s.seed, k) * SCENE_ART), Math.floor(chance(s.seed, k + 30) * 7), k % 3 === 0 ? C.white : C.haze)
  }
  b.each((x, y) => {
    const d = Math.hypot(x - 10, (y - 13) * 1.1)
    if (d < 8) {
      b.dot(x, y, C.rust, 0.7 * (1 - d / 8))
    }
    if (y > 16) {
      b.dot(x, y, d < 6 ? (bayer(x, y) < 0.5 ? C.ochre : C.darkRock) : C.abyss)
    }
  })
  b.stamp(8, 9, FIRE, FIRE_INKS)
  b.stamp(2, 9, SITTER, SITTER_INKS)
  b.stamp(15, 9, FACING, SITTER_INKS)
}

const SHIP = ['.........w', '.......www', '......wwWW', '..h..wwWW.', '..hhwwcW..', '...hwWW...', '..ohhWh...', '.oyo.hhh..', 'oyo...h...', '.o........'] as const

const starfarers: Scene = (b, s) => {
  b.sky(s.seed)
  b.ball(2.5, 23.5, 13, [C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow], 0.3, -0.9)
  b.star(18, 2, 1.6, 5600, 2.5)
  b.stamp(6, 4, SHIP, { w: C.white, W: C.steel, c: C.cyan, h: inksOf(s.hue)[2], o: C.starOrange, y: C.starPale })
  for (let k = 0; k < 6; k++) {
    b.dot(6 - k * 0.8, 14 + k * 0.8, k % 2 === 0 ? C.steel : C.haze, 0.9 - k * 0.1)
  }
}

const contact: Scene = (b, s) => {
  b.sky(s.seed)
  b.ball(2, 12.5, 6.5, inksOf(s.hue), 0.75, -0.5)
  b.ball(18, 7.5, 6.5, inksOf(s.hue2), -0.75, 0.5)
  b.burst(10, 10, 4.6, [C.white, C.starPale, C.starYellow])
  b.dot(10, 10, C.white)
}

const PLATE = ['.eee.', 'effff', 'efffd', '.ddd.'] as const
const PLATES = [[3, 0], [8, 0], [13, 0], [0, 4], [16, 4], [0, 9], [16, 9], [0, 14], [16, 14], [3, 17], [8, 17], [13, 17], [5, 4], [11, 13]] as const

const swarm: Scene = (b, s) => {
  const [wash, fill, route, edge] = inksOf(s.hue)
  b.sky(s.seed)
  b.star(10, 10, 3.2, s.tempK ?? 5600, 3.5)
  PLATES.forEach(([x, y], k) => {
    if (chance(s.seed + 9, k) < 0.78) {
      b.stamp(x, y, PLATE, x + y < 17 ? { e: edge, f: fill, d: wash } : { e: C.starYellow, f: route, d: fill })
    }
  })
}

const CROWN = ['y...y...y', 'yy.yyy.yy', 'yyyyyyyyy', 'yoyyoyyoy'] as const

const united: Scene = (b, s) => {
  b.sky(s.seed, 5)
  b.galaxy(10, 12.5, 9.5, [...inksOf(s.hue), C.white], WARM_HEART, s.seed, 0.6, -0.3)
  b.stamp(6, 1, CROWN, { y: MAP_INK.crown, o: MAP_INK.crownDark })
}

const BANNER = ['mhhhh.', 'mffff.', 'mfff..', 'mffff.', 'm.....', 'm.....', 'm.....'] as const

/* A turning point: their banner where the way forks, one way lit. */
const choice: Scene = (b, s) => {
  const inks = inksOf(s.hue)
  b.sky(s.seed, 7)
  b.star(3, 4, 1.8, 6000, 2.5)
  b.ball(17, 4, 2, [C.navy, C.slate, C.steel], 0.6, 0.6)
  for (let k = 0; k < 7; k++) {
    b.dot(9 - k * 0.85, 14 - k * 1.25, C.starYellow)
    b.dot(8 - k * 0.85, 14 - k * 1.25, C.starOrange, 0.6)
    b.dot(11 + k * 0.85, 14 - k * 1.25, C.slate)
  }
  b.ball(10, 25, 9.5, inks, -0.3, -0.9, 0.2)
  b.stamp(10, 11, BANNER, { m: C.mist, h: inks[3], f: inks[1] })
}

const war: Scene = (b, s) => {
  b.ground([C.deep, C.maroon, C.rust, C.ember], (_, y) => y / 17)
  b.each((x, y) => {
    if (y > 16) {
      b.dot(x, y, C.abyss)
    }
  })
  const flag = (x: number, inks: readonly number[], side: number): void => {
    b.line(x, 4, x, 17, C.mist)
    for (let row = 0; row < 6; row++) {
      const long = row === 2 || row === 3 ? 6 : 7
      for (let q = 1; q < long; q++) {
        b.dot(x + side * q, 4 + row + (q > 3 ? 1 : 0), inks[row === 0 ? 3 : 1])
      }
    }
  }
  flag(2, inksOf(s.hue), 1)
  flag(18, inksOf(s.hue2), -1)
  b.burst(10, 14, 5, [C.white, C.starYellow, C.starOrange])
}

const lost: Scene = (b, s) => {
  b.ground([C.deep, C.maroon, C.rust], (_, y) => y / 19)
  b.star(13.5, 10.5, 4.5, 3200, 2)
  b.each((x, y) => {
    const top = 9 + Math.floor(chance(s.seed, Math.floor(x / 3)) * 7) + (chance(s.seed, x + 40) < 0.35 ? 1 : 0)
    if ((x % 3 !== 2 && y >= top) || y >= 18) {
      b.dot(x, y, x % 3 === 0 && y < 18 ? C.slate : C.abyss)
    }
  })
}

export const PEOPLE_SCENES = { life, minds, starfarers, contact, swarm, united, choice, war, lost } as const
