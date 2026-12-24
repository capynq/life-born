import { run } from '../lib/run'

/* git, run for one repository. Paths are always literal: no globs, no pathspec magic. */

const UNSET = { GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined }

export class Refusal extends Error {
  readonly code: number = 1
}

export interface GitOptions {
  index?: string
  detached?: boolean
}

export interface Git {
  root: string
  run: (args: string[], options?: GitOptions) => Promise<string>
}

export function gitAt(root: string): Git {
  return {
    root,
    run: async (args, options = {}) => {
      const env = { ...UNSET, ...(options.index ? { GIT_INDEX_FILE: options.index } : {}) }
      const ran = await run(['git', '--literal-pathspecs', '-c', 'core.quotePath=false', ...args], { cwd: root, env, detached: options.detached })
      if (ran.code !== 0) throw new Refusal(`git ${args[0]} failed: ${ran.output.trim()}`)
      return ran.stdout.replace(/\n$/, '')
    },
  }
}

export async function succeeds(git: Git, args: string[]): Promise<boolean> {
  try {
    await git.run(args)
    return true
  } catch {
    return false
  }
}

export const isAncestor = (git: Git, older: string, newer: string): Promise<boolean> => succeeds(git, ['merge-base', '--is-ancestor', older, newer])
