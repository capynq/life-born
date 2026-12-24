/* The numbers of the code rules, what to do when one is broken, and where each applies. One source: tests/file-size.test.ts takes LINE_LIMIT from here. */

export const LINE_LIMIT = 500

export const LIST_FILE = 'scripts/checks/rules.list.txt'

/* While many agents add files to folders already over the limit, such a folder growing is a warning. The folder move sets this to false. */
export const FOLDERS_MAY_GROW = true

/* Folders whose files are counted per folder; the code rules read only CODE_DIRS, tests are exempt from them. */
export const FOLDER_DIRS = ['src', 'scripts', 'tests']
export const CODE_DIRS = ['src', 'scripts']
export const FOLDER_FILE = /\.(ts|tsx|js|mjs|css)$/
export const CODE_FILE = /\.(ts|tsx|mjs)$/
export const DECLARATION_FILE = /\.d\.ts$/
export const CONSTANTS_FILE = /\.constants\.ts$/

/* An error class this short may share a file. */
export const SMALL_ERROR_LINES = 15

export interface Rule {
  limit: number
  unit: string
  fix: string
  /* A counted rule follows code between files: its total over the whole list is what may not grow. */
  counted?: true
}

export const RULES = {
  'folder-files': { limit: 12, unit: 'files in the folder', fix: 'move some into a subfolder by concern' },
  'function-lines': { limit: 80, unit: 'lines', fix: 'split it' },
  parameters: { limit: 7, unit: 'parameters', fix: 'pass one object' },
  nesting: { limit: 4, unit: 'levels of nesting', fix: 'return early or take a block out' },
  complexity: { limit: 25, unit: 'paths (complexity)', fix: 'split it or use a table' },
  'file-functions': { limit: 25, unit: 'functions', fix: 'split the file' },
  'file-classes': { limit: 1, unit: 'classes', fix: 'give each class its own file' },
  'file-exports': { limit: 20, unit: 'exports', fix: 'split the file' },
  any: { limit: 0, unit: 'of `any`', fix: 'name the type', counted: true },
  'double-cast': { limit: 0, unit: '`as unknown as`', fix: 'fix the type instead', counted: true },
  'ts-directive': { limit: 0, unit: 'directive(s) without a reason', fix: 'use @ts-expect-error and say why', counted: true },
  'default-export': { limit: 0, unit: 'default export(s)', fix: 'export it by name', counted: true },
  'export-let': { limit: 0, unit: 'exported let/var', fix: 'export a function that reads it', counted: true },
  'empty-catch': { limit: 0, unit: 'empty catch(es)', fix: 'say in a note why nothing is done', counted: true },
  console: { limit: 0, unit: 'console call(s)', fix: 'drop it, or move it to src/dev', counted: true },
  clock: { limit: 0, unit: 'clock or Math.random call(s)', fix: 'pass the time in, or use src/sim/rng.ts', counted: true },
  'module-let': { limit: 0, unit: 'module-level let', fix: 'hold the state in a controller or class', counted: true },
} satisfies Record<string, Rule>

export type RuleId = keyof typeof RULES

/* Where a rule applies, when that is not all of src and scripts. */
export const ONLY_IN: Partial<Record<RuleId, RegExp>> = {
  'default-export': /^src\//,
  console: /^src\/(?!bench\/|dev\/)/,
  clock: /^src\/(sim|engine|features|systems|surface)\//,
  'module-let': /^src\//,
}

/* Sim-side files that may read the wall clock: it times work and never changes a result. `calls` is how many, no more and no fewer. */
export const CLOCK_ALLOWED: Record<string, { calls: number; why: string }> = {
  'src/engine/systems.ts': { calls: 2, why: 'times each system for the stats and the profiler' },
  'src/sim/gravityPool.ts': { calls: 4, why: 'gives up on a gravity helper that does not start or answer; the forces are the same without it' },
}
