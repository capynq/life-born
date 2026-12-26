import { statfsSync, statSync } from 'node:fs'
import { homedir, totalmem } from 'node:os'
import { freeLevel, userProcesses } from './native'

/* What the machine has left. */

export interface Readings {
  levelPercent: number
  availableBytes: number
  processes: number
  /* Free on the Mac's own drive, or on the run's where that is another and has less. */
  diskBytes: number
  /* The run's folder, when its drive is the one with less. */
  diskOf?: string
  /* The run's folder, when it cannot be read: its drive is unplugged. */
  gone?: string
}

export interface Drive {
  device: number
  freeBytes: number
}

function see(path: string): Drive {
  const disk = statfsSync(path)
  return { device: statSync(path).dev, freeBytes: disk.bavail * disk.bsize }
}

/* The Mac's own drive holds the home folder, and swap shares it, wherever the run stands: it is always looked at. */
export function drives(home: string, folder: string, look: (path: string) => Drive = see): Pick<Readings, 'diskBytes' | 'diskOf' | 'gone'> {
  const own = look(home)
  try {
    const there = look(folder)
    if (there.device === own.device || there.freeBytes >= own.freeBytes) return { diskBytes: own.freeBytes }
    return { diskBytes: there.freeBytes, diskOf: folder }
  } catch {
    return { diskBytes: own.freeBytes, gone: folder }
  }
}

export function readMachine(folder: string = homedir()): Readings {
  const levelPercent = freeLevel()
  return { levelPercent, availableBytes: (levelPercent / 100) * totalmem(), processes: userProcesses(), ...drives(homedir(), folder) }
}
