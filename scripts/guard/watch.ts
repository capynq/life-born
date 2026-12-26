import type { Limits } from './args'
import { DISK_STOP_GB, EXIT, GIB, KILL_GRACE_MS, LEVEL_STOP_PERCENT, ONE_FIRST_MS, RUNNER, SWEEP_GRACE_MS, TICK_MS, diskOn, gbText } from './guard.constants'
import { readMachine, type Readings } from './machine'
import { held, sendTo, tracker, type Member } from './tree'

/* Looks at the run several times a second, and ends it when it holds more than it booked, has too many processes, runs longer than allowed, or the machine runs short. */

export interface Watch {
  /* The exit code of what was killed, null while nothing was. */
  code: () => number | null
  /* TERM now, KILL after the grace, for as long as anything of the run lives. */
  end: (graceMs: number) => void
  /* Ends what the command left running; resolves once none of it is left. */
  close: () => Promise<number>
  /* The most seen at one look: of all together, of one process, and of processes. */
  peak: () => { all: number; one: number; count: number }
}

interface State {
  code: number | null
  /* Set while the heaviest has been killed alone: when the rest follows. */
  restBy: number | null
  /* Set once all are ending: when TERM turns into KILL. */
  killBy: number | null
}

/* The parent and the command of a process, as ps says them. */
function row(pid: number): { parent: number; command: string } {
  const said = Bun.spawnSync(['ps', '-ww', '-o', 'ppid=,command=', '-p', String(pid)]).stdout.toString().trim()
  const gap = said.indexOf(' ')
  return gap < 0 ? { parent: 0, command: '' } : { parent: Number(said.slice(0, gap)), command: said.slice(gap + 1).trim() }
}

const brief = (command: string): string => command.replace(/\/\S*\/(?=\S)/g, '').slice(0, 80)

const counted = (n: number): string => `${n} ${n === 1 ? 'process' : 'processes'}`

const say = (line: string): void => void process.stderr.write(`guard: ${line}\n`)

/* Too much memory: the heaviest alone when a runner started it, else all. */
function overMemory(state: State, members: Member[], limits: Limits, end: (graceMs: number) => void): void {
  const heaviest = members.reduce((best, m) => (m.bytes > best.bytes ? m : best))
  const total = held(members)
  const reason = `the run held ${gbText(total)}, over its ${limits.gb} GB`
  const { parent, command } = row(heaviest.pid)
  state.code ??= EXIT.memory
  if (members.some((m) => m.pid === parent) && RUNNER.test(row(parent).command)) {
    sendTo([heaviest.pid], 'SIGKILL')
    state.restBy = Date.now() + ONE_FIRST_MS
    say(`killed pid ${heaviest.pid} \`${brief(command)}\` holding ${gbText(heaviest.bytes)}: ${reason}`)
    return
  }
  end(KILL_GRACE_MS)
  say(`killed the run, ${counted(members.length)}, the heaviest \`${brief(command)}\` holding ${gbText(heaviest.bytes)}: ${reason}`)
}

/* Too many processes: a chain grows while it is asked to end, so all go at once. */
function overCount(state: State, root: number, members: Member[], limits: Limits): void {
  state.code ??= EXIT.memory
  state.killBy = Date.now()
  sendTo([-root, ...members.map((m) => m.pid)], 'SIGKILL')
  say(`killed the run: it held ${counted(members.length)}, over its ${limits.procs}`)
}

/* What ends the whole run at once, with the code it gives. */
export function outOfBounds(limits: Limits, ranMs: number, readings: () => Readings = readMachine): { code: number; reason: string } | null {
  if (ranMs > limits.time * 1000) return { code: EXIT.time, reason: `it ran longer than its ${limits.time} s` }
  const { diskBytes, diskOf, levelPercent } = readings()
  if (diskBytes < DISK_STOP_GB * GIB) return { code: EXIT.pressure, reason: `only ${diskOn(diskBytes, diskOf)}` }
  if (levelPercent < LEVEL_STOP_PERCENT) return { code: EXIT.pressure, reason: `the system has only ${levelPercent}% of its memory free` }
  return null
}

export function watch(root: number, limits: Limits, folder: string): Watch {
  const sample = tracker(root)
  const state: State = { code: null, restBy: null, killBy: null }
  const most = { all: 0, one: 0, count: 0 }
  const started = Date.now()
  const pids = (): number[] => sample().map((m) => m.pid)
  const end = (graceMs: number): void => {
    const by = Date.now() + graceMs
    if (state.killBy === null) sendTo(pids(), 'SIGTERM')
    state.killBy = Math.min(state.killBy ?? by, by)
  }

  const look = (): void => {
    if (state.killBy !== null) {
      if (Date.now() >= state.killBy) sendTo(pids(), 'SIGKILL')
      return
    }
    const members = sample()
    if (members.length === 0) return
    const total = held(members)
    most.all = Math.max(most.all, total)
    most.one = members.reduce((one, m) => Math.max(one, m.bytes), most.one)
    most.count = Math.max(most.count, members.length)
    if (members.length > limits.procs) return overCount(state, root, members, limits)
    const over = total > limits.gb * GIB
    if (state.restBy !== null) {
      if (!over) state.restBy = null
      else if (Date.now() >= state.restBy) {
        end(KILL_GRACE_MS)
        say(`killed the rest of the run, ${counted(members.length)} holding ${gbText(total)}: still over its ${limits.gb} GB`)
      }
      return
    }
    if (over) return overMemory(state, members, limits, end)
    const out = outOfBounds(limits, Date.now() - started, () => readMachine(folder))
    if (!out) return
    state.code ??= out.code
    end(KILL_GRACE_MS)
    say(`killed the run, ${counted(members.length)} holding ${gbText(total)}: ${out.reason}`)
  }

  /* A guard that fails must not leave its run unwatched. */
  const tick = (): void => {
    try {
      look()
    } catch (error) {
      state.code ??= EXIT.pressure
      say(`killed the run: the guard could not watch it (${(error as Error).message})`)
      end(0)
    }
  }
  const timer = setInterval(tick, TICK_MS)

  const close = async (): Promise<number> => {
    clearInterval(timer)
    const left = pids()
    if (left.length === 0) return 0
    sendTo(left, 'SIGTERM')
    for (let waited = 0; waited < 2; waited++) {
      await Bun.sleep(SWEEP_GRACE_MS)
      if (pids().length === 0) return left.length
    }
    sendTo(pids(), 'SIGKILL')
    return left.length
  }

  return { code: () => state.code, end, close, peak: () => most }
}
