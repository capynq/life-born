import type { RenameCheck } from '../names/book'
import { NAME_MAX } from '../names/generate'
import { element } from './dom'

export type NameEditReason = 'tooLong' | 'badChars' | 'taken' | 'noBody'

export type NameEditOutcome = { ok: true } | { ok: false; reason: NameEditReason }

export interface NameEditHandlers {
  validate(text: string): RenameCheck
  commit(text: string): NameEditOutcome
  cancel(): void
}

export interface KeyLike {
  key: string
  stopPropagation(): void
  preventDefault(): void
}

export type EditKey = 'commit' | 'cancel' | 'type'

export const REASON_TEXT: Record<NameEditReason, string> = {
  tooLong: `${NAME_MAX} characters at most`,
  badChars: "Letters, digits, spaces, - and ' only",
  taken: 'That name is taken',
  noBody: 'This star is gone',
}

export function editKeyOf(key: string): EditKey {
  if (key === 'Enter') {
    return 'commit'
  }
  if (key === 'Escape') {
    return 'cancel'
  }
  return 'type'
}

export function routeEditKey(event: KeyLike, onCommit: () => void, onCancel: () => void): void {
  event.stopPropagation()
  const action = editKeyOf(event.key)
  if (action === 'type') {
    return
  }
  event.preventDefault()
  if (action === 'commit') {
    onCommit()
  } else {
    onCancel()
  }
}

export function renameStillValid(editing: number | null, selected: number | null): boolean {
  return editing !== null && editing === selected
}

export function nameWriteOf(editing: boolean, name: string): string | undefined {
  return editing ? undefined : name
}

export function editHelpText(generated: string): string {
  return `Enter saves · Esc cancels · empty restores ${generated}`
}

export class NameEdit {
  readonly node: HTMLElement
  private readonly input: HTMLInputElement
  private readonly help: HTMLElement
  private readonly error: HTMLElement
  private handlers: NameEditHandlers | null = null
  private isActive = false

  constructor() {
    this.node = element('div', 'name-edit')
    this.node.hidden = true
    this.input = element('input', 'name-input')
    this.input.type = 'text'
    this.input.maxLength = NAME_MAX
    this.input.autocomplete = 'off'
    this.input.spellcheck = false
    this.input.setAttribute('aria-label', 'Star name')
    this.help = element('div', 'name-help')
    this.error = element('div', 'name-error')
    this.error.hidden = true
    this.input.addEventListener('keydown', (event) => {
      routeEditKey(event, () => {
        this.commit()
      }, () => {
        this.cancel()
      })
    })
    this.input.addEventListener('keyup', (event) => {
      event.stopPropagation()
    })
    this.input.addEventListener('keypress', (event) => {
      event.stopPropagation()
    })
    this.input.addEventListener('input', () => {
      this.check()
    })
    this.input.addEventListener('blur', () => {
      if (this.isActive) {
        this.cancel()
      }
    })
    this.node.append(this.input, this.help, this.error)
  }

  get active(): boolean {
    return this.isActive
  }

  open(current: string, generated: string, handlers: NameEditHandlers): void {
    this.isActive = true
    this.handlers = handlers
    this.node.hidden = false
    this.input.value = current
    this.help.textContent = editHelpText(generated)
    this.error.hidden = true
    this.input.focus()
    this.input.select()
  }

  close(): void {
    if (!this.isActive) {
      return
    }
    this.isActive = false
    this.handlers = null
    this.node.hidden = true
    this.input.value = ''
    this.error.hidden = true
    this.input.blur()
  }

  private check(): void {
    if (this.handlers === null) {
      return
    }
    const check = this.handlers.validate(this.input.value)
    this.showError(check.ok ? null : check.reason)
  }

  private commit(): void {
    const handlers = this.handlers
    if (handlers === null) {
      return
    }
    const outcome = handlers.commit(this.input.value)
    if (outcome.ok) {
      this.close()
    } else {
      this.showError(outcome.reason)
    }
  }

  private cancel(): void {
    const handlers = this.handlers
    if (handlers === null) {
      return
    }
    this.close()
    handlers.cancel()
  }

  private showError(reason: NameEditReason | null): void {
    this.error.hidden = reason === null
    this.error.textContent = reason === null ? '' : REASON_TEXT[reason]
  }
}
