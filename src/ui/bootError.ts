import { element } from './dom'

export function showBootError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error)
  const scrim = element('div', 'welcome boot-error')
  const panel = element('div', 'panel welcome-panel')
  panel.setAttribute('role', 'alertdialog')
  const head = element('div', 'panel-head')
  head.append(element('div', 'title', 'Life-Born could not start'))
  const actions = element('div', 'welcome-actions')
  const reload = element('button', 'btn-text', 'Reload')
  reload.type = 'button'
  reload.addEventListener('click', () => {
    location.reload()
  })
  const fresh = element('button', 'btn-text', 'Start fresh')
  fresh.type = 'button'
  fresh.addEventListener('click', () => {
    const query = new URLSearchParams(location.search)
    query.set('resume', '0')
    location.replace(`${location.pathname}?${query.toString()}${location.hash}`)
  })
  actions.append(reload, fresh)
  panel.append(head, element('p', 'welcome-line', message), actions)
  scrim.append(panel)
  document.body.append(scrim)
}
