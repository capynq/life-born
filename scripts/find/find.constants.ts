/* The words and numbers of `bun run find`. This file is left out of the index's words, or its synonyms would answer every question. */

/* Where the built index lives: `out/` is not in git. */
export const INDEX_FILE = 'out/find/index.json'

export const SOURCE_DIRS = ['src', 'scripts', 'tests']
export const DOC_DIRS = ['docs', '.claude/rules']
export const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'out', 'fixtures'])
/* Files whose strings are the words of searches: indexed by name and imports only, or they would answer the questions. */
export const NAMES_ONLY = new Set(['scripts/find/find.constants.ts', 'scripts/find/measure/questions.constants.ts', 'tests/find/find.test.ts'])

export const STOP_WORDS = new Set(
  'a an the of to in on at by for with from and or is are be been being it its this that these those what which who whom where when how why does do did done can could will would into over under as per each all any not no if then else i my me we you your their them they he she his her some there here so than too very just also only about after before between itself themselves get got'.split(' '),
)

/* Words that mean the same here: the everyday word and the code's. Each row is one idea. */
export const SYNONYMS: string[][] = [
  ['civ', 'civilisation', 'civilization', 'people', 'alien'],
  ['sun', 'star'],
  ['craft', 'ship'],
  ['hole', 'blackhole'],
  ['card', 'panel', 'window'],
  ['clock', 'speed', 'pace', 'time'],
  ['random', 'rng', 'dice', 'seed'],
  ['merge', 'join', 'collide', 'collision', 'bump'],
  ['impact', 'strike', 'rock', 'asteroid'],
  ['save', 'persist', 'storage', 'store', 'keep'],
  ['death', 'die', 'remnant'],
  ['lifetime', 'burn'],
  ['famine', 'food', 'hunger', 'starve'],
  ['war', 'fight'],
  ['size', 'radius', 'big'],
  ['portrait', 'face', 'picture'],
  ['key', 'keyboard', 'shortcut'],
  ['ask', 'choose', 'choice', 'pick'],
  ['end', 'fate'],
  ['habitable', 'living', 'life'],
  ['name', 'identity'],
  ['count', 'number'],
  ['surface', 'land', 'terrain', 'ground'],
  ['class', 'kind', 'type'],
]

export const FIELD_NAMES = ['name', 'folder', 'exports', 'header', 'comments', 'ids', 'strings', 'notes'] as const
export type Field = (typeof FIELD_NAMES)[number]

/* How much a word in each place counts, and how much a long place is discounted (BM25F). */
export const FIELDS: Record<Field, { weight: number; lengthShare: number }> = {
  name: { weight: 5, lengthShare: 0.3 },
  folder: { weight: 1.5, lengthShare: 0.3 },
  exports: { weight: 4, lengthShare: 0.5 },
  header: { weight: 3, lengthShare: 0.5 },
  comments: { weight: 0.5, lengthShare: 0.75 },
  ids: { weight: 0.5, lengthShare: 0.75 },
  strings: { weight: 1, lengthShare: 0.75 },
  notes: { weight: 6, lengthShare: 0.5 },
}
/* The ranking's numbers, tuned on half of the questions in tests/find.test.ts. */
export const RANKING = {
  synonym: 1,
  /* How many weighed mentions of a term it takes to count half. */
  k1: 15,
  /* A file that meets more of the question's ideas gains up to this share. */
  coverage: 0.5,
  /* A file many others import is more often the one meant: its score grows by this times the log of their count. */
  used: 0.05,
  /* Word and number files hold many words and decide little. */
  wordsFile: 0.75,
}

export type Kind = 'code' | 'tool' | 'test' | 'note' | 'design'
export const KIND_WEIGHT: Record<Kind, number> = { code: 1, tool: 0.85, test: 0.45, note: 0.7, design: 0.4 }
export const FACE_BONUS = 1.03

export const RESULT_LINES = 7
export const DOC_LINES_AT_MOST = 2
export const TESTS_NAMED = 4
export const WHAT_CHARS = 110
