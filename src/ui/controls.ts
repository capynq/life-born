import { ACTION_LABELS, type Action } from './actions'
import { speedLabel } from './describe'
import { element, iconButton, setText } from './dom'
import { iconSvg, type IconName } from './icons'

export interface ControlState {
  speed: number
  paused: boolean
  darkMatter: boolean
  canSlower: boolean
  canFaster: boolean
}

export class ControlBar {
  private readonly playButton: HTMLButtonElement
  private readonly slowerButton: HTMLButtonElement
  private readonly fasterButton: HTMLButtonElement
  private readonly darkButton: HTMLButtonElement
  private readonly speedText: HTMLSpanElement
  private paused: boolean | null = null

  constructor(parent: HTMLElement, dispatch: (action: Action) => void) {
    const root = element('div', 'controls')
    root.setAttribute('role', 'toolbar')
    root.setAttribute('aria-label', 'Simulation controls')

    this.playButton = this.bind('pause', 'pause', dispatch)
    this.slowerButton = this.bind('slower', 'slower', dispatch)
    this.speedText = element('span', 'speed')
    this.speedText.setAttribute('aria-live', 'polite')
    this.fasterButton = this.bind('faster', 'faster', dispatch)
    this.darkButton = this.bind('toggleDarkMatter', 'darkMatter', dispatch)
    this.darkButton.setAttribute('aria-pressed', 'false')
    const zoomOut = this.bind('zoomOut', 'zoomOut', dispatch)
    const zoomIn = this.bind('zoomIn', 'zoomIn', dispatch)
    const reset = this.bind('resetView', 'reset', dispatch)
    const help = this.bind('help', 'help', dispatch)

    root.append(
      this.playButton,
      this.slowerButton,
      this.speedText,
      this.fasterButton,
      this.darkButton,
      zoomOut,
      zoomIn,
      reset,
      help,
    )
    parent.append(root)
  }

  update(state: ControlState): void {
    if (this.paused !== state.paused) {
      this.paused = state.paused
      this.playButton.innerHTML = iconSvg(state.paused ? 'play' : 'pause')
      this.decorate(this.playButton, state.paused ? 'Play' : ACTION_LABELS.pause.label, 'pause')
    }
    setText(this.speedText, speedLabel(state.speed, state.paused))
    this.slowerButton.disabled = !state.canSlower
    this.fasterButton.disabled = !state.canFaster
    this.darkButton.setAttribute('aria-pressed', String(state.darkMatter))
  }

  private bind(action: Action, icon: IconName, dispatch: (action: Action) => void): HTMLButtonElement {
    const button = iconButton(icon, ACTION_LABELS[action].label)
    this.decorate(button, ACTION_LABELS[action].label, action)
    button.addEventListener('click', () => {
      dispatch(action)
    })
    return button
  }

  private decorate(button: HTMLButtonElement, label: string, action: Action): void {
    button.setAttribute('aria-label', label)
    button.dataset.tip = `${label} — ${ACTION_LABELS[action].hotkey}`
  }
}
