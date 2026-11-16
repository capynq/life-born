import type { Region } from './region'

export interface CommandMap {
  bang: { count?: number }
}

export type Command = {
  [K in keyof CommandMap]: { type: K } & CommandMap[K]
}[keyof CommandMap]

export interface StampedCommand {
  step: number
  command: Command
}

export type CommandHandler<K extends keyof CommandMap> = (
  region: Region,
  command: { type: K } & CommandMap[K],
) => void
