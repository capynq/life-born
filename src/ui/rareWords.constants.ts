/* Card words of the rare stars (LB-144). */
export const BROWN_WORDS = {
  name: 'Brown dwarf',
  stage: 'Stage slowly cooling',
  note: 'Too light to burn like a star: it glows with the heat of its birth',
  pair: 'Binary · star and brown dwarf',
} as const

const flung = (kms: string): string => `Its partner blew up and let it go: ${kms} km a second through gas that piles up ahead`

/* What a card adds to the word of a rare star, and its line of story. */
export const RARE_STAR_WORDS = {
  disc: { word: (kind: string): string => `${kind} · spun flat`, note: (wide: string): string => `Spins so fast that it is ${wide} times as wide as tall and sheds a disc of gas` },
  soot: { word: (): string => 'Carbon giant', note: 'It puffs out its carbon as shells of soot', wound: 'It puffs out its carbon as soot, which its partner winds into a spiral' },
  bow: { word: (kind: string): string => `${kind} · runaway`, note: flung },
  dust: { word: (kind: string): string => `${kind} · dusted`, note: 'Dust of a world struck by something huge passes before it and hides up to a fifth of its light' },
} as const
/* Kilometres a second in one of the game's units of speed. */
export const KM_S_PER_SPEED = 17.6
