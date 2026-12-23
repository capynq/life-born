import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { Hints } from '../src/ui/hints'
import { type StubElement, withStubDom } from './helpers/stubDom'

const css = readFileSync('src/ui/style.css', 'utf8')

describe('tips and toasts stack at the bottom', () => {
  test('the tip tells the parent its height while it shows, and takes it back when it goes', () => {
    withStubDom((root) => {
      let resized = (): void => {}
      const held = globalThis.ResizeObserver
      globalThis.ResizeObserver = (class {
        constructor(on: () => void) {
          resized = on
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }) as unknown as typeof ResizeObserver
      const set = new Map<string, string>()
      Object.assign(root.style, { setProperty: (name: string, value: string) => set.set(name, value), removeProperty: (name: string) => set.delete(name) })
      new Hints(root as unknown as HTMLElement, () => {})
      const tip = root.find((n: StubElement) => n.className === 'hint')[0] as unknown as { offsetHeight: number }
      Object.defineProperty(tip, 'offsetHeight', { configurable: true, get: () => 96 })
      resized()
      expect(set.get('--hint-h')).toBe('96px')
      Object.defineProperty(tip, 'offsetHeight', { configurable: true, get: () => 0 })
      resized()
      expect(set.has('--hint-h')).toBe(false)
      globalThis.ResizeObserver = held
    })
  })

  test('the toasts stand on the tip, and both keep left of an open card', () => {
    expect(css).toContain('calc(var(--tip-low) + var(--hint-lift, 0px) + var(--gap) + var(--hint-h, -100vh)));')
    expect(css).toMatch(/\n\.hint \{[^}]*bottom: calc\(var\(--tip-low\) \+ var\(--hint-lift, 0px\)\);/)
    expect(css).toContain('#ui:has(> .card) .hint {\n    --hint-full:')
    expect(css).toContain('#ui:has(> .card) .toasts {\n    --toast-w:')
  })

  test('an open Codex lies under them, a tip takes its own width beside it, and a toast that would leave the top is not drawn', () => {
    const rule = (selector: string): string => css.split(`\n${selector} {`)[1]?.split('}')[0] ?? ''
    expect(rule('.codex-dock')).toContain('z-index: var(--z-codex);')
    expect(css).toContain('#ui .hint {\n    width: max-content;')
    expect(rule('.toasts')).toContain('max-height: calc(100dvh - var(--toast-low) - var(--gutter));')
    expect(rule('.toasts')).toContain('flex-flow: column-reverse wrap;')
    expect(rule('.toast:last-child')).toContain('order: -1;')
  })
})
