/* The command line of verify. */

export const USAGE = 'usage: bun run verify [--changed | --quick [--files <list>] [--beside <list>] | --head] [--record] [--report <file>] [--nice <0..19>]'

export interface Options {
  mode: 'full' | 'changed' | 'quick' | 'head'
  record: boolean
  nice: number
  /* A file naming the changed files, one a line; without it git is asked. */
  files?: string
  /* The files of commits that came in since; only the tests both lists move are run. */
  beside?: string
  report?: string
}

const MODES = { '--changed': 'changed', '--quick': 'quick', '--head': 'head' } as const
const VALUES = { '--files': 'files', '--beside': 'beside', '--report': 'report' } as const

export function parseOptions(args: string[]): Options | null {
  const options: Options = { mode: 'full', record: false, nice: 19 }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--') continue
    else if (arg === '--record') options.record = true
    else if (arg === '--nice') options.nice = Number(args[++i] ?? NaN)
    else if (arg in MODES) {
      if (options.mode !== 'full') return null
      options.mode = MODES[arg as keyof typeof MODES]
    } else if (arg in VALUES) {
      const value = args[++i]
      if (value === undefined) return null
      options[VALUES[arg as keyof typeof VALUES]] = value
    } else return null
  }
  const listed = options.files !== undefined || options.beside !== undefined
  if (listed && options.mode !== 'quick') return null
  if (options.record && (options.mode === 'quick' || options.mode === 'head')) return null
  return Number.isInteger(options.nice) && options.nice >= 0 && options.nice <= 19 ? options : null
}
