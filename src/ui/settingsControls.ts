import { element } from './dom'
import type { SaveControls, Toggle } from './settingsModel'
import { AUTOSAVE_TIP, FORGET_ARMED_LABEL, FORGET_LABEL, QUIET_TIP } from './settingsText'
import { attachElementTip, type TipLayer } from './tooltip'

export type Segment = [string, boolean, () => void]

const FORGET_ARM_MS = 4000

export function segments(items: Segment[]): HTMLElement {
  const group = element('div', 'settings-seg')
  for (const [text, pressed, action] of items) {
    const button = element('button', 'btn', text)
    button.type = 'button'
    button.setAttribute('aria-pressed', String(pressed))
    button.addEventListener('click', action)
    group.append(button)
  }
  return group
}

export function actionButton(text: string, action: () => void): HTMLElement {
  const button = element('button', 'btn', text)
  button.type = 'button'
  button.addEventListener('click', action)
  return button
}

export function row(label: string, control: HTMLElement, help?: string): HTMLElement {
  const wrap = element('div', 'settings-row')
  const holder = element('div', 'settings-seg')
  holder.append(control)
  wrap.append(element('div', 'settings-label', label), holder)
  if (help !== undefined) {
    wrap.append(element('div', 'settings-help', help))
  }
  return wrap
}

export function tipButtons(group: HTMLElement, tip: string, tips: TipLayer | null): void {
  for (const button of group.querySelectorAll<HTMLElement>('button')) {
    button.dataset.tip = tip
    if (tips !== null) {
      attachElementTip(tips, button)
    }
  }
}

export function onOffRow(label: string, on: boolean, set: (value: boolean) => void, tip: string, help: string, tips: TipLayer | null): HTMLElement {
  const group = segments([
    ['Off', !on, () => set(false)],
    ['On', on, () => set(true)],
  ])
  if (tips !== null) {
    tipButtons(group, tip, tips)
  }
  return row(label, group, help)
}

export function quietRow(quiet: Toggle, onSet: (on: boolean) => void, tips: TipLayer | null): HTMLElement {
  const on = quiet.get()
  const group = segments([
    ['Off', !on, () => onSet(false)],
    ['On (Q)', on, () => onSet(true)],
  ])
  if (tips !== null) {
    tipButtons(group, QUIET_TIP, tips)
  }
  return row('Quiet · no pop-ups', group)
}

export function autosaveRow(saves: SaveControls, onSet: (on: boolean) => void, onForget: () => void, tips: TipLayer | null): HTMLElement {
  const on = saves.autosave.get()
  const group = segments([
    ['Off', !on, () => onSet(false)],
    ['On', on, () => onSet(true)],
  ])
  tipButtons(group, AUTOSAVE_TIP, tips)
  const wrap = element('div', 'settings-save')
  wrap.append(row('Autosave', group), element('div', 'settings-note', saves.status()))
  const forget = element('button', 'btn-text', FORGET_LABEL)
  forget.type = 'button'
  let armed: number | null = null
  forget.addEventListener('click', () => {
    if (armed === null) {
      forget.textContent = FORGET_ARMED_LABEL
      armed = window.setTimeout(() => {
        armed = null
        forget.textContent = FORGET_LABEL
      }, FORGET_ARM_MS)
      return
    }
    window.clearTimeout(armed)
    onForget()
  })
  wrap.append(forget)
  return wrap
}

export function statusRow(label: string, run: () => Promise<string>): HTMLElement {
  const group = element('div', 'settings-seg')
  const status = element('span', 'settings-copy')
  group.append(
    actionButton(label, () => {
      status.textContent = 'Working…'
      run().then(
        (text) => {
          status.textContent = text
        },
        () => {
          status.textContent = 'Failed'
        },
      )
    }),
    status,
  )
  return group
}

export function copyRow(onCopy: (status: HTMLElement) => void): HTMLElement {
  const group = element('div', 'settings-seg')
  const status = element('span', 'settings-copy')
  group.append(
    actionButton('Copy', () => {
      onCopy(status)
    }),
    status,
  )
  return group
}
