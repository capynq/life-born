import type { RGB } from '../../base/math'

/* How long the years take on the machine: the older the universe the quicker they go by, as if by a logarithm. Measured over 48 seeds, whose first star is found between 1.0 and 2.7 billion years, half of them by 1.5; `first` is the year of the first look, where one looks from earlier it is that year. */
export const YEARS = { bends: 2.6e9, first: 1e9 } as const
/* The bar, by that time with the first look for a star as one: it goes evenly at `pace` up to `even`, then ever slower, and never stands. */
export const BAR = { pace: 0.72, even: 1.1, eager: 3.2 } as const
/* The years on the picture follow the simulation's, softly. */
export const COUNTS = 4

/* Seconds after the burst in which the years and the bar are written, and in which they go once she has her star. */
export const SHOWN = { from: 2.2, to: 3.6 } as const

export const MILLION = 1e6
export const WORDS = { million: 'million years', billion: 'billion years' } as const
/* Where it stands: the middle of the top, from the upper edge, in cells; and what lies between its parts. */
export const LAID = { y: 15, digit: 1, word: 5, gap: 7 } as const
/* Behind it all it is darker, so that it reads on the brightest gas: so much at the upper edge of the picture and about the words, and softly less within so many cells of its sides and its lower end. */
export const SHADE = { ink: [8, 7, 18], most: 0.8, across: 84, down: 34 } as const
export const TRACK = { wide: 168, high: 5, share: 0.42, sign: 9 } as const

export const INKS = {
  letter: [236, 232, 246],
  bed: [28, 25, 49],
  rim: [68, 63, 100],
  hot: [255, 122, 72],
  gold: [255, 214, 128],
  top: [255, 244, 214],
  sea: [88, 170, 214],
  land: [126, 206, 132],
  night: [58, 60, 104],
} as const satisfies Record<string, RGB>

/* The figures of the age, all of one width, so that nothing shifts while they run. */
export const FIGURES: Record<string, readonly string[]> = {
  '0': ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
  '1': ['..##..', '.###..', '####..', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '######'],
  '2': ['.####.', '##..##', '....##', '....##', '...##.', '..##..', '.##...', '##....', '##....', '######'],
  '3': ['.####.', '##..##', '....##', '....##', '..###.', '....##', '....##', '....##', '##..##', '.####.'],
  '4': ['...###', '..####', '.##.##', '.##.##', '##..##', '##..##', '######', '....##', '....##', '....##'],
  '5': ['######', '##....', '##....', '##....', '#####.', '....##', '....##', '....##', '##..##', '.####.'],
  '6': ['.####.', '##..##', '##....', '##....', '#####.', '##..##', '##..##', '##..##', '##..##', '.####.'],
  '7': ['######', '....##', '....##', '...##.', '...##.', '..##..', '..##..', '..##..', '..##..', '..##..'],
  '8': ['.####.', '##..##', '##..##', '##..##', '.####.', '##..##', '##..##', '##..##', '##..##', '.####.'],
  '9': ['.####.', '##..##', '##..##', '##..##', '##..##', '.#####', '....##', '....##', '##..##', '.####.'],
  '.': ['..', '..', '..', '..', '..', '..', '..', '..', '##', '##'],
}
