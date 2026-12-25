import { hex, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Marks } from './stars/chart'

interface Sign {
  rows: readonly string[]
  inks: Readonly<Record<string, RGB>>
}

const SIGN: Readonly<Record<keyof Marks, Sign>> = {
  water: {
    rows: [
      '......a......',
      '.....aba.....',
      '.....bbb.....',
      '....abbbb....',
      '....bbbbb....',
      '...abbbbbb...',
      '..aabbbbbbc..',
      '..abbbbbbbc..',
      '.aabbbbbbbcc.',
      '.awbbbbbbbcc.',
      '.awwbbbbbccc.',
      '..bwwbbbccc..',
      '...bbbcccc...',
    ],
    inks: { a: hex('#a8e6ff'), b: hex('#4aa8f0'), c: hex('#2466c0'), w: hex('#eafaff') },
  },
  leaf: {
    rows: [
      '.........aaa.',
      '.aaa...aabbbb',
      'aabbb..abbbbb',
      'abbbbb.bbbbb.',
      '.bbbbbdbbbb..',
      '..bbbddbb....',
      '....ddd......',
      '......d......',
      '......d......',
      '......d......',
      '...eeedeee...',
      '..eeeeeeeee..',
      '...fffffff...',
    ],
    inks: { a: hex('#d6f89a'), b: hex('#62cc58'), d: hex('#3a9450'), e: hex('#a87850'), f: hex('#6a4838') },
  },
  wreck: {
    rows: [
      '..........a..',
      '.........ab..',
      '........abb..',
      '..g....abbc..',
      '.g....abbbc..',
      '..g..abwwbc..',
      '.....bbwwc...',
      '....bbbbc....',
      '..rbbbbc.....',
      '..rrbbc...b..',
      '.rrrbc...bbc.',
      'eeeerreeebbce',
      '.eeeeeeeeeee.',
    ],
    inks: { a: hex('#ffe0b4'), b: hex('#d09a74'), c: hex('#8a6068'), w: hex('#7ad0f0'), r: hex('#e06848'), g: hex('#9a94a8'), e: hex('#6a5a6c') },
  },
  people: {
    rows: [
      '......a......',
      '.....aaa.....',
      '....aaaaa....',
      '...aaaaaaa...',
      '..aaaaaaaaa..',
      '.aaaaaaaaaaa.',
      '..bbbbbbbbb..',
      '..bwwbbbwwb..',
      '..bwwbbbwwb..',
      '..bbbbbbbbb..',
      '..bbbbwbbbb..',
      '..bbbwwwbbb..',
      '..cccwwwccc..',
    ],
    inks: { a: hex('#e0784c'), b: hex('#b08468'), c: hex('#7c5a54'), w: hex('#fff0a8') },
  },
  dead: {
    rows: [
      '....aa.aa....',
      '..aa.....aa..',
      '.a.........a.',
      '.a.........a.',
      'a.....c.....a',
      '.....cbc.....',
      'a...cbbbc...a',
      '.....cbc.....',
      'a.....c.....a',
      '.a.........a.',
      '.a.........a.',
      '..aa.....aa..',
      '....aa.aa....',
    ],
    inks: { a: hex('#b088c8'), b: hex('#f4f6ff'), c: hex('#94a4d8') },
  },
}

export const SIGN_ORDER = Object.keys(SIGN) as (keyof Marks)[]

const DARK: RGB = [6, 7, 16]
const HALF = 6

/* A small picture one understands without a word, on its own bit of dark. */
export function paintSign(s: Screen, what: keyof Marks, x: number, y: number, a: number): void {
  const { rows, inks } = SIGN[what]
  const left = Math.round(x) - HALF
  const top = Math.round(y) - HALF
  const inked = (i: number, j: number): boolean => (rows[j]?.[i] ?? '.') !== '.'
  for (let j = -1; j <= rows.length; j++) {
    for (let i = -1; i <= rows[0].length; i++) {
      if (inked(i, j)) {
        s.ink(left + i, top + j, inks[rows[j][i]], a)
      } else if (inked(i - 1, j) || inked(i + 1, j) || inked(i, j - 1) || inked(i, j + 1)) {
        s.ink(left + i, top + j, DARK, a * 0.7)
      }
    }
  }
}
