import { usage } from './native'
import { REAP_FILE } from './reap'

/* A shell that only waits on a pipe from the guard. A word on it says the run is over; its closing says the guard died, however it did, and the run is ended. The shell leads a group of its own and is deaf to TERM, so what kills the guard, or its group and its parent, does not reach it. It stays the guard's child: Bun closes the pipe to one that has ended. */

const WAIT = 'trap "" HUP INT TERM QUIT; read -r group start || exit 0; read -r word || exec "$0" "$1" "$group" "$start"'

export interface Leash {
  /* The process group to end should the guard die. */
  tie: (group: number) => void
  /* The run has ended: nothing is to be done. */
  loose: () => void
}

export function leash(): Leash {
  const shell = Bun.spawn(['/bin/sh', '-c', WAIT, process.execPath, REAP_FILE], { cwd: '/', stdin: 'pipe', stdout: 'ignore', stderr: 'ignore', detached: true })
  const send = (line: string): void => {
    shell.stdin.write(`${line}\n`)
    shell.stdin.flush()
  }
  return {
    tie: (group) => send(`${group} ${usage(group)?.start ?? 0}`),
    loose: () => {
      send('done')
      void shell.stdin.end()
    },
  }
}
