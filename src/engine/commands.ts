import type { Region } from './region'

export interface CommandMap {
  bang: { count?: number }
}

export type Command = {
  [K in keyof CommandMap]: { type: K } & CommandMap[K]
}[keyof CommandMap]

/* `step` is where the command was received. A command with a `year` is keyed by that world-year and runs in the civ loop, not at a step start; an entry without one is step-keyed, as every older log and save. */
export interface StampedCommand {
  step: number
  command: Command
  year?: number
}

export type CommandHandler<K extends keyof CommandMap> = (
  region: Region,
  command: { type: K } & CommandMap[K],
) => void
