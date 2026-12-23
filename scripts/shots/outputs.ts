import { renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { Cell, Shot } from './plan'
import { SHEET_FILE, SIDE_SUFFIXES } from './shots.constants'

/* The names of everything a run writes under --out, and how a picture gets its name. */

export const stillFile = (cell: Cell, suffix: string): string => `${cell.file}${suffix}.png`
export const framesDir = (cell: Cell, suffix: string): string => join('frames', `${cell.file}${suffix}`)
export const gifFile = (shot: Shot): string => `${shot.name}.gif`

/* The name a picture has until it is accepted. */
export const draftOf = (file: string): string => file.replace(/\.png$/, '.part.png')

/* Takes away what this plan writes, both sides of it, so nothing of an earlier run passes for this one's. Nothing else is touched. */
export function clearOutputs(out: string, shots: readonly Shot[], cells: readonly Cell[]): void {
  const files = [SHEET_FILE, ...shots.filter((shot) => shot.film !== null).map(gifFile)]
  const folders: string[] = []
  for (const cell of cells) {
    for (const suffix of SIDE_SUFFIXES) {
      if (cell.film === 'none') {
        files.push(stillFile(cell, suffix), draftOf(stillFile(cell, suffix)))
      } else {
        folders.push(framesDir(cell, suffix))
      }
    }
  }
  for (const file of files) {
    rmSync(join(out, file), { force: true })
  }
  for (const folder of folders) {
    rmSync(join(out, folder), { recursive: true, force: true })
  }
}

/* The accepted pictures take their names; every other draft of the same shot is removed. */
export function keepDrafts(accepted: readonly string[], drafted: Iterable<string>): void {
  for (const file of accepted) {
    renameSync(draftOf(file), file)
  }
  for (const file of drafted) {
    rmSync(draftOf(file), { force: true })
  }
}
