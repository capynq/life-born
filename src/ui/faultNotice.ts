import type { Fault } from '../worker/fault'
import { element } from './dom'

const TITLES = {
  sim: 'The simulation stopped',
  page: 'Something went wrong drawing the universe',
} as const

export function showFaultNotice(fault: Fault): void {
  document.querySelector('.fault-notice')?.remove()
  const scrim = element('div', 'welcome fault-notice')
  const panel = element('div', 'panel welcome-panel')
  panel.setAttribute('role', 'alertdialog')
  const head = element('div', 'panel-head')
  head.append(element('div', 'title', TITLES[fault.where]))
  const actions = element('div', 'welcome-actions')
  const reload = element('button', 'btn-text', 'Reload')
  reload.type = 'button'
  reload.addEventListener('click', () => {
    location.reload()
  })
  actions.append(reload)
  if (fault.where === 'page') {
    const dismiss = element('button', 'btn-text', 'Dismiss')
    dismiss.type = 'button'
    dismiss.addEventListener('click', () => {
      scrim.remove()
    })
    actions.append(dismiss)
  }
  panel.append(head, element('p', 'welcome-line', fault.message), actions)
  scrim.append(panel)
  const host = document.getElementById('ui') ?? document.body
  host.append(scrim)
}
