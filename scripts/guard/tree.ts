import { childPids, groupPids, usage } from './native'

/* The processes of a run: its first one, all that descend from it, and all in the process group it leads. One seen once stays, whatever becomes of its parent or its group. */

export interface Member {
  pid: number
  bytes: number
}

export function tracker(root: number): () => Member[] {
  const seen = new Map<number, bigint>()
  return () => {
    /* A pid comes round again; with another start time it is not ours. */
    for (const [pid, start] of seen) if (usage(pid)?.start !== start) seen.delete(pid)
    const queue = [root, ...groupPids(root), ...seen.keys()]
    const alive = new Map<number, Member>()
    for (let i = 0; i < queue.length; i++) {
      const pid = queue[i]
      if (pid === process.pid || alive.has(pid)) continue
      const used = usage(pid)
      if (!used) continue
      alive.set(pid, { pid, bytes: used.bytes })
      seen.set(pid, used.start)
      queue.push(...childPids(pid))
    }
    return [...alive.values()]
  }
}

export const held = (members: Member[]): number => members.reduce((sum, member) => sum + member.bytes, 0)

export function sendTo(pids: number[], signal: NodeJS.Signals): void {
  for (const pid of pids) {
    try {
      process.kill(pid, signal)
    } catch {
      /* Gone already. */
    }
  }
}
