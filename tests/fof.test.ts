import { describe, expect, test } from 'bun:test'
import { friendsOfFriends } from '../src/sim/fof'
import { Rng } from '../src/sim/rng'

function canonical(groups: number[][]): number[][] {
  return groups.map((g) => [...g].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0])
}

function bruteForceGroups(x: number[], y: number[], linkingLength: number): number[][] {
  const n = x.length
  const limit = linkingLength * linkingLength
  const seen = new Array<boolean>(n).fill(false)
  const groups: number[][] = []
  for (let start = 0; start < n; start++) {
    if (seen[start]) {
      continue
    }
    seen[start] = true
    const queue = [start]
    const group: number[] = []
    while (queue.length > 0) {
      const i = queue.pop() as number
      group.push(i)
      for (let j = 0; j < n; j++) {
        if (seen[j]) {
          continue
        }
        const dx = x[j] - x[i]
        const dy = y[j] - y[i]
        if (dx * dx + dy * dy < limit) {
          seen[j] = true
          queue.push(j)
        }
      }
    }
    groups.push(group)
  }
  return groups
}

describe('friendsOfFriends', () => {
  test('matches a brute-force connected-components search on clustered points', () => {
    const rng = new Rng(9)
    const x: number[] = []
    const y: number[] = []
    for (let c = 0; c < 8; c++) {
      const cx = rng.range(100, 700)
      const cy = rng.range(100, 700)
      for (let k = 0; k < 60; k++) {
        x.push(cx + rng.gaussian() * 10)
        y.push(cy + rng.gaussian() * 10)
      }
    }
    for (let k = 0; k < 120; k++) {
      x.push(rng.range(0, 800))
      y.push(rng.range(0, 800))
    }
    const ids = x.map((_, i) => i + 1)
    const linkingLength = 6

    const fof = friendsOfFriends(x, y, ids, linkingLength)
    const expected = bruteForceGroups(x, y, linkingLength)
    expect(canonical(fof.groups)).toEqual(canonical(expected))
    expect(fof.groupOf).toHaveLength(x.length)
    for (let g = 0; g < fof.groups.length; g++) {
      for (const k of fof.groups[g]) {
        expect(fof.groupOf[k]).toBe(g)
      }
    }
    for (let g = 1; g < fof.groups.length; g++) {
      expect(fof.groups[g - 1].length).toBeGreaterThanOrEqual(fof.groups[g].length)
    }
  })
})
