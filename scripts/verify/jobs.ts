import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'

/* How many test processes run at once. With the owner at the computer their play must not stutter; with nobody there the fast cores are free, less what other work already holds. Runs of verify beside each other share that room. */

export interface Machine {
  cores: number
  fast: number
  load: number
  idleSeconds: number
}

export const IDLE_AFTER_S = 600
const AT_WORK = 4
/* A run cannot take back processes from one that started before it, so a later one takes what is left, but never so few that it hardly ends. */
const AT_LEAST = 2

/* `taken` is what other runs of verify hold. */
export function jobCount({ cores, fast, load, idleSeconds }: Machine, taken = 0): number {
  const present = idleSeconds <= IDLE_AFTER_S
  const alone = present ? Math.min(cores, load > cores ? AT_WORK - 1 : AT_WORK) : Math.max(Math.min(AT_WORK, cores), Math.min(fast, cores - Math.floor(load)))
  if (taken === 0) return alone
  return Math.max(Math.min(AT_LEAST, alone), Math.min(alone, (present ? AT_WORK : fast) - taken))
}

export function idleSecondsOf(registry: string): number {
  return Number(/"HIDIdleTime" = (\d+)/.exec(registry)?.[1] ?? 0) / 1e9
}

function said(command: string[]): string {
  try {
    return Bun.spawnSync(command, { env: { ...process.env, LC_ALL: 'C', TZ: 'UTC0' } }).stdout.toString()
  } catch {
    return ''
  }
}

/* What cannot be read counts as the owner being there. */
export function readMachine(): Machine {
  const mac = process.platform === 'darwin'
  const cores = availableParallelism()
  return {
    cores,
    fast: (mac ? Number(said(['sysctl', '-n', 'hw.perflevel0.logicalcpu'])) : 0) || cores,
    load: loadavg()[0],
    idleSeconds: mac ? idleSecondsOf(said(['ioreg', '-c', 'IOHIDSystem'])) : 0,
  }
}

const running = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/* When a process began, as ps says it; empty where that cannot be read. A process id comes round again within minutes, the two together do not. */
export const startedAt = (pid: number): string => said(['ps', '-o', 'lstart=', '-p', String(pid)]).trim()

/* The processes a claim holds; null for one whose run is gone, which is removed. */
function claimed(folder: string, name: string): number | null {
  const marker = join(folder, name)
  let text = ''
  try {
    text = readFileSync(marker, 'utf8')
  } catch {
    return null
  }
  /* Being written. */
  if (text === '') return null
  const [processes, ...rest] = text.split(' ')
  const began = rest.join(' ')
  const pid = Number(name)
  const now = running(pid) ? startedAt(pid) : null
  if (began !== '' && now !== null && (now === '' || began === '?' || now === began)) return Number(processes) || 0
  rmSync(marker, { force: true })
  return null
}

/* The runs of verify testing on this machine now: a file a process, holding how many test processes it has and when it began. */
export function company(folder = join(tmpdir(), 'lifeborn-verify-runs'), everyMs = 5000, limitMs = 600_000) {
  const mine = join(folder, String(process.pid))
  const began = startedAt(process.pid) || '?'
  let holding = 0
  const hold = (processes: number): void => {
    holding = processes
    mkdirSync(folder, { recursive: true })
    writeFileSync(mine, `${processes} ${began}`)
  }
  const leave = (): void => rmSync(mine, { force: true })
  const claims = (): number[] => {
    const names = existsSync(folder) ? readdirSync(folder).filter((name) => /^\d+$/.test(name) && Number(name) !== process.pid) : []
    return names.map((name) => claimed(folder, name)).filter((held) => held !== null)
  }
  const others = (): boolean => claims().length > 0
  const taken = (): number => claims().reduce((sum, held) => sum + held, 0)
  /* Resolves true after waiting for the others to finish. It steps out meanwhile, so that two which wait do not hold each other. */
  const untilAlone = async (): Promise<boolean> => {
    if (!others()) return false
    leave()
    const until = Date.now() + limitMs
    while (others() && Date.now() < until) await Bun.sleep(everyMs)
    hold(holding)
    return true
  }
  return { hold, leave, others, taken, untilAlone }
}
