import type { SaveIndexEntry } from '../save/format'
import { element } from './dom'
import { formatYears, yearsOf } from './timeScale'

export type ReplaceOldest = Pick<SaveIndexEntry, 'seed' | 'summary'>

export interface ReplaceView {
  heading: string
  lines: string[]
  open: string
  cancel: string
}

function starsText(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'star' : 'stars'}`
}

/* `same`: the file holds the kept universe itself, at another moment. */
export function replaceView(oldest: ReplaceOldest, same = false): ReplaceView {
  const age = formatYears(yearsOf(oldest.summary.epochTime)).toLowerCase()
  return {
    heading: same ? 'Put the file in its place?' : 'Make room for this universe?',
    lines: [
      same ? `Seed ${oldest.seed} is already saved. Opening this file puts the file's moment in its place.` : `Three universes are already saved. Opening this file removes seed ${oldest.seed}, the one saved longest ago.`,
      `${same ? 'The saved one' : 'That universe'} is ${age} old and has ${starsText(oldest.summary.stars)}.`,
    ],
    open: 'Open',
    cancel: 'Cancel',
  }
}

export function askReplace(oldest: ReplaceOldest, same = false): Promise<boolean> {
  return new Promise((resolve) => {
    const view = replaceView(oldest, same)
    const scrim = element('div', 'welcome replace-universe')
    const panel = element('div', 'panel welcome-panel')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-label', view.heading)
    const head = element('div', 'panel-head')
    head.append(element('div', 'title', view.heading))
    const body = element('div', 'welcome-lines')
    for (const line of view.lines) {
      body.append(element('p', 'welcome-line', line))
    }
    const actions = element('div', 'welcome-actions')
    const cancel = element('button', 'btn-text', view.cancel)
    cancel.type = 'button'
    const open = element('button', 'btn-text welcome-primary', view.open)
    open.type = 'button'
    actions.append(cancel, open)
    panel.append(head, body, actions, element('p', 'welcome-note', 'Cancel keeps every saved universe.'))
    scrim.append(panel)
    const host = document.getElementById('ui') ?? document.body
    host.append(scrim)

    const finish = (ok: boolean): void => {
      window.removeEventListener('keydown', onKey, true)
      scrim.remove()
      resolve(ok)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      finish(false)
    }
    window.addEventListener('keydown', onKey, true)
    cancel.addEventListener('click', () => {
      finish(false)
    })
    open.addEventListener('click', () => {
      finish(true)
    })
    cancel.focus()
  })
}
