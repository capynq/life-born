import { element } from './dom'
import { showElementTip, attachElementTip, type TipLayer } from './tooltip'

export interface SettingsRowParts {
  id: string
  label: string
  tip: string
  control: HTMLElement
  /* The key that does the same, or a short state, before the control. */
  hint?: string
  tips: TipLayer | null
}

/* One setting (LB-135): its label, a hint and its control on one line. The help is the row's tooltip, and the control's description for a screen reader. */
export function settingsRow({ id, label, tip, control, hint, tips }: SettingsRowParts): HTMLElement {
  const row = element('div', 'settings-row')
  row.dataset.tip = tip
  if (tips !== null) {
    attachElementTip(tips, row, false)
    row.addEventListener('focusin', (event) => {
      if (event.target instanceof HTMLElement && event.target.dataset.tip === undefined && event.target.matches(':focus-visible')) {
        showElementTip(tips, row)
      }
    })
    row.addEventListener('focusout', () => tips.hide(row))
  }
  const name = element('label', 'settings-label', label)
  const help = element('span', 'settings-help', tip)
  help.id = `settings-help-${id}`
  help.hidden = true
  control.id = `settings-${id}`
  control.setAttribute('aria-describedby', help.id)
  control.setAttribute('aria-label', label)
  if (control instanceof HTMLButtonElement) {
    name.htmlFor = control.id
  }
  row.append(name)
  if (hint !== undefined && hint !== '') {
    row.append(element('span', 'settings-hint', hint))
  }
  row.append(control, help)
  return row
}
