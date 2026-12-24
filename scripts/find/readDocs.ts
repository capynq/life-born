import { type Kind } from './find.constants'

/* The written notes: each markdown file cut at its headings, so a hit points at a section. */

export interface Section {
  path: string
  kind: Kind
  line: number
  title: string
  body: string
}

export const isNote = (path: string): boolean => path.endsWith('CLAUDE.md') || path.startsWith('.claude/rules/')

const kindOfDoc = (path: string): Kind => (isNote(path) || path === 'docs/handoff.md' || path === 'docs/frame-order.md' ? 'note' : 'design')

export function sectionsOf(path: string, text: string): Section[] {
  const kind = kindOfDoc(path)
  const sections: Section[] = [{ path, kind, line: 1, title: path, body: '' }]
  text.split('\n').forEach((line, i) => {
    const heading = /^#{1,3}\s+(.*)/.exec(line)
    if (heading) sections.push({ path, kind, line: i + 1, title: heading[1], body: '' })
    else sections[sections.length - 1].body += `${line}\n`
  })
  return sections.filter((s) => s.body.trim() !== '')
}
