import type { Fault, FaultKind } from '../worker/fault'
import { element } from './dom'
import { FAULT_DISMISS, FAULT_NOTICES, FAULT_RELOAD } from './faultNotice.constants'

const STOPPED_CLASS = 'fault-stopped'

/* After these no sim runs: the notice has no Dismiss, and a lesser fault does not replace it. */
const STOPS: ReadonlySet<FaultKind | 'page'> = new Set<FaultKind | 'page'>(['step', 'start'])

export function takeDownFaultNotice(message: string): void {
  const standing = document.querySelector<HTMLElement>('.fault-notice')
  if (standing?.dataset.fault === message) {
    standing.remove()
  }
}

export function showFaultNotice(fault: Fault, dismissed: () => void = () => undefined): void {
  const kind = fault.kind ?? (fault.where === 'page' ? 'page' : 'step')
  const standing = document.querySelector('.fault-notice')
  if (standing !== null && standing.classList.contains(STOPPED_CLASS) && !STOPS.has(kind)) {
    return
  }
  standing?.remove()
  const scrim = element('div', 'welcome fault-notice')
  scrim.dataset.fault = fault.message
  const panel = element('div', 'panel welcome-panel')
  panel.setAttribute('role', 'alertdialog')
  const head = element('div', 'panel-head')
  head.append(element('div', 'title', FAULT_NOTICES[kind].title))
  const actions = element('div', 'welcome-actions')
  const reload = element('button', 'btn-text', FAULT_RELOAD)
  reload.type = 'button'
  reload.addEventListener('click', () => {
    location.reload()
  })
  actions.append(reload)
  if (STOPS.has(kind)) {
    scrim.classList.add(STOPPED_CLASS)
  } else {
    const dismiss = element('button', 'btn-text', FAULT_DISMISS)
    dismiss.type = 'button'
    dismiss.addEventListener('click', () => {
      scrim.remove()
      dismissed()
    })
    actions.append(dismiss)
  }
  const { line } = FAULT_NOTICES[kind]
  panel.append(head, ...(line === '' ? [] : [element('p', 'welcome-line', line)]), element('p', 'welcome-line', fault.message), actions)
  scrim.append(panel)
  const host = document.getElementById('ui') ?? document.body
  host.append(scrim)
}
