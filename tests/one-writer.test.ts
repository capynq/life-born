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

describe('one sender of the watched world (LB-124 W4)', () => {
  test('only WorldWatch asks the worker to watch a world; the dev hook pins through it', () => {
    expect(hits(/\.watchWorld\(/, ['src/app/worldWatch.ts'])).toEqual([
      'src/app/people/peopleWiring.ts: w.lifeWatch.setMindsAction((host, slot, where) => mode.watchWorld(host, slot, where))',
      'src/dev/worldHooks.ts: watchWorld: (sysId, slot = 0) => source.watchWorld(sysId === null ? null : { sysId, slot }),',
    ])
    expect(readFileSync(join(ROOT, 'src/app/devWiring.ts'), 'utf8')).toContain('watchWorld: (world: { sysId: number; slot: number } | null) => w.worldViews.watch.pin(world)')
  })
})

describe('one sender of the watched impacts (LB-129)', () => {
  test('only ImpactLook asks the worker to watch impacts, from one line', () => {
    expect(hits(/\.watchImpacts\(/, ['src/app/impactLook.ts'])).toEqual([])
    const own = readFileSync(join(ROOT, 'src/app/impactLook.ts'), 'utf8').split('\n').filter((line) => /\.watchImpacts\(/.test(line))
    expect(own.length).toBe(1)
  })

  test('the worker is asked to watch a system\'s trips from one line, which only TripWatch\'s send reaches', () => {
    expect(hits(/\.watchTrips\??\.?\(/, [])).toEqual(['src/app/impactWiring.ts: this.trips = new TripWatch((sysId) => deps.client.watchTrips?.(sysId))'])
    expect(hits(/\bnew TripWatch\(/, [])).toEqual(['src/app/impactWiring.ts: this.trips = new TripWatch((sysId) => deps.client.watchTrips?.(sysId))'])
    const own = readFileSync(join(ROOT, 'src/app/tripWatch.ts'), 'utf8').split('\n').filter((line) => /this\.send\(/.test(line))
    expect(own.length).toBe(1)
  })

  test('the automatic slow-down is the one place a fall changes the pick', () => {
    expect(hits(/\bIMPACT_WATCH\b/, ['src/app/impact.constants.ts', 'src/config.ts'])).toEqual([])
    expect(hits(/\bIMPACT_WATCH_YEARS_PER_SECOND\b/, ['src/app/impactSlow.ts', 'src/app/impact.constants.ts'])).toEqual([])
  })
})

describe('one writer for the view centre (LB-135)', () => {
  test('only ViewRoom gives the camera its room, from one line', () => {
    expect(hits(/\.holdRoom\(/, ['src/app/viewRoom.ts'])).toEqual([])
    const own = readFileSync(join(ROOT, 'src/app/viewRoom.ts'), 'utf8').split('\n').filter((line) => /\.holdRoom\(/.test(line))
    expect(own.length).toBe(1)
  })

  test('inside the Camera only holdRoom() assigns the room', () => {
    const source = readFileSync(join(ROOT, 'src/render/camera.ts'), 'utf8')
    const writes = source.split('\n').filter((line) => /this\.(?:liftRows|coverRows)\s*[-+*/]?=(?!=)/.test(line))
    expect(writes.map((line) => line.trim())).toEqual(['this.liftRows = eased / 2', 'this.coverRows = settled'])
  })
})
