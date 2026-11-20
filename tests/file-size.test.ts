import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

/* Ratchet: files over LIMIT are listed with today's line count; they may shrink but never grow, and drop off the list once at or under LIMIT. */

const ROOT = resolve(import.meta.dir, '..')
const SCAN_DIRS = ['src', 'scripts']
const LIMIT = 500

const OVER_LIMIT: Record<string, number> = {
  'src/main.ts': 3296,
  'scripts/tune.ts': 2036,
  'src/sim/barnesHut.ts': 1304,
  'scripts/disc-probe.ts': 1202,
  'src/names/book.ts': 1043,
  'src/render/closeGlobe.ts': 980,
  'src/ui/feedPolicy.ts': 911,
  'src/render/scene.ts': 772,
  'src/render/effects.ts': 738,
  'src/galaxies/tracker.ts': 639,
  'src/worker/simHost.ts': 636,
  'src/render/planets.ts': 633,
  'src/render/galaxyBorders.ts': 622,
  'src/render/closeScene.ts': 615,
  'src/ui/describe.ts': 598,
  'src/engine/region.ts': 598,
  'src/features/planetSystems.ts': 534,
  'src/ui/infoCard.ts': 530,
  'src/sim/spatialHash.ts': 522,
  'src/features/cosmos.ts': 521,
  'src/features/starFormation.ts': 515,
  'src/features/blackHoleJets.ts': 514,
  'src/galaxies/forecast.ts': 513,
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return walk(full)
    return name.endsWith('.ts') ? [full] : []
  })
}

function lineCount(file: string): number {
  return readFileSync(file, 'utf8').split('\n').length - 1
}

const sizes = new Map<string, number>()
for (const dir of SCAN_DIRS) {
  for (const file of walk(join(ROOT, dir))) {
    sizes.set(relative(ROOT, file).split(sep).join('/'), lineCount(file))
  }
}

const HINT = 'split it or move code into a new module (CLAUDE.md, Conventions)'

describe('file size ratchet', () => {
  test(`every file not on the list is at most ${LIMIT} lines`, () => {
    const offenders = [...sizes]
      .filter(([file, lines]) => !(file in OVER_LIMIT) && lines > LIMIT)
      .map(([file, lines]) => `${file}: ${lines} lines (${HINT})`)
    expect(offenders).toEqual([])
  })

  test('files on the list may not grow', () => {
    const offenders = Object.entries(OVER_LIMIT)
      .filter(([file]) => !sizes.has(file) || (sizes.get(file) ?? 0) > OVER_LIMIT[file])
      .map(([file, ceiling]) =>
        sizes.has(file)
          ? `${file}: ${sizes.get(file)} lines, ceiling ${ceiling}: files over the limit may not grow`
          : `${file}: not found, remove it from OVER_LIMIT`,
      )
    expect(offenders).toEqual([])
  })

  test('files on the list are still over the limit', () => {
    const offenders = Object.keys(OVER_LIMIT)
      .filter((file) => sizes.has(file) && (sizes.get(file) ?? 0) <= LIMIT)
      .map((file) => `${file}: now ${sizes.get(file)} lines, at or under ${LIMIT}: remove it from OVER_LIMIT`)
    expect(offenders).toEqual([])
  })
})
