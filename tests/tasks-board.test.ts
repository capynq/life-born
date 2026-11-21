import { describe, expect, test } from 'bun:test'
import { TASKS_DIR, checkBoard, checkEntries, nextId, parseTask, readEntries, renderBoard, slugify } from '../scripts/board'

const header = (overrides: Record<string, string> = {}) => {
  const fields: Record<string, string> = {
    id: 'LB-12',
    title: 'Saves survive updates',
    kind: 'task',
    status: 'next',
    priority: 'P1',
    size: 'M',
    area: '[saves, ui]',
    depends: '[LB-10]',
    owner: '',
    created: '2026-11-21',
    done: '',
    ...overrides,
  }
  const body = Object.entries(fields).map(([key, value]) => `${key}: ${value}`)
  return ['---', ...body, '---', '## Why', '', '## Done when', '', '## Notes', ''].join('\n')
}

describe('task board on tasks/', () => {
  test('every task file is valid and BOARD.md is current', () => {
    const { tasks, errors } = checkEntries(readEntries(TASKS_DIR))
    expect(errors).toEqual([])
    expect(tasks.length).toBeGreaterThan(0)
    expect(checkBoard(TASKS_DIR, tasks)).toEqual([])
  })
})

describe('task parser', () => {
  test('accepts the restricted frontmatter', () => {
    const { task, errors } = parseTask(header(), 'LB-12-saves-survive-updates.md')
    expect(errors).toEqual([])
    expect(task?.id).toBe('LB-12')
    expect(task?.area).toEqual(['saves', 'ui'])
    expect(task?.depends).toEqual(['LB-10'])
    expect(task?.owner).toBe('')
  })

  test('rejects a bad enum value, a bad list and a bad date', () => {
    const bad = parseTask(header({ priority: 'P9', area: 'saves', created: '2026-13-01' }), 'LB-12-saves-survive-updates.md')
    expect(bad.task).toBeNull()
    expect(bad.errors.join('\n')).toContain('bad priority')
    expect(bad.errors.join('\n')).toContain('bad area')
    expect(bad.errors.join('\n')).toContain('bad created')
  })

  test('rejects a missing field, an unknown field and a comment inside a value', () => {
    const missing = header().replace('size: M\n', '')
    expect(parseTask(missing, 'LB-12-saves-survive-updates.md').errors.join('\n')).toContain('missing field "size"')
    const unknown = header({ colour: 'red' })
    expect(parseTask(unknown, 'LB-12-saves-survive-updates.md').errors.join('\n')).toContain('unknown field "colour"')
    const inline = parseTask(header({ kind: 'task            # task | bug | idea' }), 'LB-12-saves-survive-updates.md')
    expect(inline.errors.join('\n')).toContain('bad kind')
  })

  test('done and doing need their own fields', () => {
    const done = parseTask(header({ status: 'done' }), 'LB-12-saves-survive-updates.md')
    expect(done.errors.join('\n')).toContain('needs a done date')
    const doing = parseTask(header({ status: 'doing' }), 'LB-12-saves-survive-updates.md')
    expect(doing.errors.join('\n')).toContain('needs an owner')
    const ok = parseTask(header({ status: 'done', done: '2026-11-21 1a2b3c4' }), 'LB-12-saves-survive-updates.md')
    expect(ok.errors).toEqual([])
  })
})

describe('task set checks', () => {
  test('flags duplicate ids, missing dependencies and filename mismatches', () => {
    const entries = [
      { file: 'LB-1-a.md', text: header({ id: 'LB-1', depends: '[]' }) },
      { file: 'LB-1-b.md', text: header({ id: 'LB-1', depends: '[]' }) },
      { file: 'LB-3-c.md', text: header({ id: 'LB-2', depends: '[LB-9]' }) },
    ]
    const errors = checkEntries(entries).errors.join('\n')
    expect(errors).toContain('duplicate id LB-1')
    expect(errors).toContain('LB-3-c.md: filename says LB-3 but id is LB-2')
    expect(errors).toContain('depends on LB-9, which does not exist')
  })

  test('renders sections in order, sorted by priority then id', () => {
    const entries = [
      { file: 'LB-2-x.md', text: header({ id: 'LB-2', priority: 'P2', depends: '[]' }) },
      { file: 'LB-1-y.md', text: header({ id: 'LB-1', priority: 'P1', depends: '[]' }) },
      { file: 'LB-3-z.md', text: header({ id: 'LB-3', priority: 'P1', status: 'doing', owner: 'me', depends: '[]' }) },
    ]
    const { tasks } = checkEntries(entries)
    const board = renderBoard(tasks)
    expect(board.indexOf('## Doing')).toBeLessThan(board.indexOf('## Next'))
    expect(board.indexOf('## Next')).toBeLessThan(board.indexOf('## Done'))
    expect(board.indexOf('LB-1-y.md')).toBeLessThan(board.indexOf('LB-2-x.md'))
  })

  test('next id is one above the highest, and slugs are kebab-case', () => {
    expect(nextId([{ file: 'LB-4-a.md', text: '' }, { file: 'LB-9-b.md', text: '' }])).toBe('LB-10')
    expect(slugify('Saves survive updates: a test!')).toBe('saves-survive-updates-a-test')
  })
})
