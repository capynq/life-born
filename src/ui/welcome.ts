import { element } from './dom'

export interface WelcomeView {
  heading: string
  lines: string[]
  canContinue: boolean
  seed: number
}

export const NEW_BANG_NOTE = 'Your current universe stays saved; reopen it with its link.'

export type WelcomeChoice = 'continue' | 'new' | 'again'

export interface WelcomeButtons {
  primary: { label: string; choice: WelcomeChoice }
  secondary: { label: string; choice: 'new' }
}

export function welcomeButtons(view: WelcomeView): WelcomeButtons {
  if (view.canContinue) {
    return { primary: { label: 'Continue', choice: 'continue' }, secondary: { label: 'New Big Bang', choice: 'new' } }
  }
  return { primary: { label: `Begin seed ${view.seed} again`, choice: 'again' }, secondary: { label: 'New Big Bang', choice: 'new' } }
}

export function welcomeKeyChoice(key: string, view: WelcomeView): WelcomeChoice | null {
  return key === 'Enter' ? welcomeButtons(view).primary.choice : null
}

export function showWelcome(parent: HTMLElement, view: WelcomeView): Promise<WelcomeChoice> {
  return new Promise((resolve) => {
    const buttons = welcomeButtons(view)
    const scrim = element('div', 'welcome')
    const panel = element('div', 'panel welcome-panel')
    panel.setAttribute('role', 'dialog')
    panel.setAttribute('aria-label', 'Welcome back')
    const head = element('div', 'panel-head')
    head.append(element('div', 'title', view.heading))
    const body = element('div', 'welcome-lines')
    for (const line of view.lines) {
      body.append(element('p', 'welcome-line', line))
    }
    const actions = element('div', 'welcome-actions')
    const primary = element('button', 'btn-text welcome-primary', buttons.primary.label)
    primary.type = 'button'
    const secondary = element('button', 'btn-text', buttons.secondary.label)
    secondary.type = 'button'
    actions.append(primary, secondary)
    panel.append(head, body, actions, element('p', 'welcome-note', NEW_BANG_NOTE))
    scrim.append(panel)
    parent.append(scrim)

    const finish = (choice: WelcomeChoice): void => {
      window.removeEventListener('keydown', onKey, true)
      scrim.remove()
      resolve(choice)
    }
    const onKey = (event: KeyboardEvent): void => {
      const choice = welcomeKeyChoice(event.key, view)
      if (choice === null) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      finish(choice)
    }
    window.addEventListener('keydown', onKey, true)
    primary.addEventListener('click', () => {
      finish(buttons.primary.choice)
    })
    secondary.addEventListener('click', () => {
      finish(buttons.secondary.choice)
    })
    primary.focus()
  })
}
