import { describe, expect, test } from 'bun:test'
import { STAR_BAND, pickLargest } from '../scripts/traceLib'

const row = (id: number, name: string, stars: number) => ({ id, name, stars })

describe('the trace picks its largest galaxy by a stable key (LB-79)', () => {
  test('a tie in the star count goes to the lowest name, whatever the row order', () => {
    expect(pickLargest([row(1, 'Zoreiel', 78), row(2, 'Lumeida', 78)]).name).toBe('Lumeida')
    expect(pickLargest([row(2, 'Lumeida', 78), row(1, 'Zoreiel', 78)]).name).toBe('Lumeida')
  })

  test('a run-to-run drift of one star in either direction picks the same galaxy', () => {
    expect(pickLargest([row(1, 'Zoreiel', 78), row(2, 'Lumeida', 79)]).name).toBe('Lumeida')
    expect(pickLargest([row(1, 'Zoreiel', 79), row(2, 'Lumeida', 78)]).name).toBe('Lumeida')
    expect(pickLargest([row(1, 'Zoreiel', 79), row(2, 'Lumeida', 80)]).name).toBe('Lumeida')
    expect(pickLargest([row(1, 'Zoreiel', 80), row(2, 'Lumeida', 79)]).name).toBe('Lumeida')
  })

  test('a clear leader still wins, and a runner-up beyond the band does not', () => {
    expect(pickLargest([row(1, 'Aaa', 60), row(2, 'Zzz', 98)]).name).toBe('Zzz')
    expect(pickLargest([row(1, 'Aaa', 98 - STAR_BAND - 1), row(2, 'Zzz', 98)]).name).toBe('Zzz')
    expect(pickLargest([row(1, 'Aaa', 98 - STAR_BAND), row(2, 'Zzz', 98)]).name).toBe('Aaa')
  })
})
