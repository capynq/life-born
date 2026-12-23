import type { Cell } from './plan'
import { EXIT_NO_BROWSER, EXIT_NO_LOCK } from './shots.constants'
import type { Result } from './turn'

export interface SideResults {
  name: string
  results: ReadonlyMap<number, Result>
}

/* One line for each picture that was not taken, with why; the frames of a film that failed alike share a line. */
export function failuresOf(cells: readonly Cell[], sides: readonly SideResults[]): string[] {
  const counted = new Map<string, number>()
  for (const side of sides) {
    cells.forEach((cell, i) => {
      const result = side.results.get(i)
      if (!result?.ok) {
        const line = `${cell.file} (${side.name}): ${result?.error ?? 'not shot'}`
        counted.set(line, (counted.get(line) ?? 0) + 1)
      }
    })
  }
  return [...counted].map(([line, n]) => (n > 1 ? `${line} [${n} frames]` : line))
}

export const anyPicture = (sides: readonly SideResults[]): boolean => sides.some((side) => [...side.results.values()].some((result) => result.ok))

export const exitCodeOf = (failures: readonly string[]): number => (failures.length === 0 ? 0 : 1)

/* The exit codes of a browser turn that end the whole run: another turn would fare no better. */
export function turnError(code: number, why: string): string | null {
  if (code === EXIT_NO_LOCK) {
    return 'no browser lock, so nothing more was shot; pictures already taken are in the --out folder, without a sheet'
  }
  return code === EXIT_NO_BROWSER ? `the browser cannot start: ${why}` : null
}
