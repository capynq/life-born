import { basename } from 'node:path'
import { ASIDE_FILE, ASIDE_PREFIX, ASIDE_SCRIPTS, DEFAULT_GB, DEFAULT_TIME_S, MOST_PROCS, NICE } from './guard.constants'

/* The guard's own options come first; from the command on, every word is the command's. */

export interface Limits {
  /* Memory booked, and the most the run may hold. */
  gb: number
  /* Seconds. */
  time: number
  /* Seconds to keep asking for a place. */
  wait: number
  /* The most processes at once. */
  procs: number
}

export interface Asked extends Limits {
  nice: number
  command: string[]
}

const OPTIONS: Readonly<Record<string, keyof Limits | 'nice'>> = { '--gb': 'gb', '--time': 'time', '--wait': 'wait', '--procs': 'procs', '--nice': 'nice' }

export function parseArgs(args: string[]): Asked | null {
  const asked: Asked = { gb: DEFAULT_GB, time: DEFAULT_TIME_S, wait: 0, procs: MOST_PROCS, nice: NICE, command: [] }
  let at = 0
  for (; at < args.length && args[at].startsWith('-'); at++) {
    if (args[at] === '--') {
      at++
      break
    }
    const key = OPTIONS[args[at]]
    const value = Number(args[++at])
    if (!key || !args[at]?.trim() || !Number.isFinite(value) || value < 0) return null
    asked[key] = value
  }
  asked.command = args.slice(at)
  /* The count may be set lower from a line, never higher. */
  const sound = asked.gb > 0 && asked.time > 0 && asked.procs >= 1 && asked.procs <= MOST_PROCS
  return asked.command.length > 0 && sound ? asked : null
}

/* What the guard runs as it is, booking nothing: verify and land see to their own booking, and a server or a light script must never be capped. */
export function stepsAside(command: string[]): boolean {
  const [program = '', ...rest] = command.slice(command.findIndex((word) => !ASIDE_PREFIX.test(word)))
  const name = basename(program)
  if (name === 'vite' || name === 'vite.js') return !rest.includes('build')
  if (name === 'node' || name === 'bunx' || name === 'npx') return rest.length > 0 && stepsAside(rest)
  if (name !== 'bun') return false
  const words = rest[0] === 'run' ? rest.slice(1) : rest
  const script = words[0] ?? ''
  return ASIDE_SCRIPTS.has(script) || ASIDE_FILE.test(script) || (/(^|\/)vite(\.js)?$/.test(script) && stepsAside(words))
}
