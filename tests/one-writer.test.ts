import { describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dir, '..')

function sources(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      out.push(...sources(path))
    } else if (name.endsWith('.ts')) {
      out.push(path)
    }
  }
  return out
}

const SIM_SIDE = ['src/worker/', 'src/sim/', 'src/features/', 'src/engine/', 'src/save/']

function hits(pattern: RegExp, skip: readonly string[]): string[] {
  const found: string[] = []
  for (const path of sources(join(ROOT, 'src'))) {
    const file = relative(ROOT, path)
    if (skip.includes(file) || SIM_SIDE.some((dir) => file.startsWith(dir))) {
      continue
    }
    readFileSync(path, 'utf8')
      .split('\n')
      .forEach((line) => {
        if (pattern.test(line)) {
          found.push(`${file}: ${line.trim()}`)
        }
      })
  }
  return found
}

describe('one writer for the camera pose (LB-16)', () => {
  test('no module outside the Camera assigns camera.x, camera.y or camera.zoom', () => {
    expect(hits(/\b(?:camera|cam)\.(?:x|y|zoom)\s*[-+*/]?=(?!=)/, ['src/render/camera.ts'])).toEqual([])
  })

  test('inside the Camera only place() assigns the pose', () => {
    const source = readFileSync(join(ROOT, 'src/render/camera.ts'), 'utf8')
    const writes = source.split('\n').filter((line) => /\b(?:this|camera)\.(?:x|y|zoom)\s*[-+*/]?=(?!=)/.test(line))
    expect(writes.map((line) => line.trim())).toEqual(['this.x = x', 'this.y = y', 'this.zoom = zoom'])
  })
})

describe('one owner for the follow flag (LB-16)', () => {
  const OWNERS = ['src/app/selectionControl.ts', 'src/ui/selection.ts']

  test('only SelectionControl toggles, locks or stops the star follow', () => {
    expect(hits(/(?<!selector)\.(?:toggleFollow|setFollowBody)\(|\.stopFollowing\(\)|(?<![.\w])(?:lockFollowBody|retarget)\(/, OWNERS)).toEqual([])
  })

  test('only GalaxyWatch.setFollowing writes the galaxy follow, and only SelectionControl calls it', () => {
    expect(hits(/\.following\s*=(?!=)/, [])).toEqual(['src/app/galaxies.ts: this.selection.following = on'])
    expect(hits(/galaxyWatch\.setFollowing\(/, ['src/app/selectionControl.ts'])).toEqual([])
  })
})
