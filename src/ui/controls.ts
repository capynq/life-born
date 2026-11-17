import { ACTION_LABELS, type Action } from './actions'
import { speedLabel } from './describe'
import { element, iconButton, setText } from './dom'
import { iconSvg, type IconName } from './icons'

export interface ControlState {
  speed: number
  effective: number
  lagging: boolean
  paused: boolean
  darkMatter: boolean
  planetOverlay: boolean
  canSlower: boolean
  canFaster: boolean
  canDive: boolean
  canNext: boolean
}

const NO_HABITABLE_TIP = 'No habitable worlds yet'

const LAG_TIP = (effective: string, requested: number): string =>
  `Running at ${effective} — this device can't keep up with ${speedLabel(requested, false)} right now`

function coarseRate(rate: number): string {
  const shown = rate >= 10 ? Math.round(rate) : Math.round(rate * 10) / 10
  return `${shown}x`
}

export class ControlBar {
  private readonly playButton: HTMLButtonElement
  private readonly slowerButton: HTMLButtonElement
  private readonly fasterButton: HTMLButtonElement
  private readonly darkButton: HTMLButtonElement
  private readonly overlayButton: HTMLButtonElement
  private readonly nextWorldButton: HTMLButtonElement
  private readonly feedButton: HTMLButtonElement
  private readonly feedBadge: HTMLSpanElement
  private readonly diveButton: HTMLButtonElement
  private readonly speedText: HTMLSpanElement
  private paused: boolean | null = null
  private nextAvailable: boolean | null = null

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
    this.overlayButton = this.bind('planetOverlay', 'planets', dispatch)
    this.overlayButton.setAttribute('aria-pressed', 'false')
    const zoomOut = this.bind('zoomOut', 'zoomOut', dispatch)
    const zoomIn = this.bind('zoomIn', 'zoomIn', dispatch)
    this.diveButton = this.bind('diveIn', 'follow', dispatch)
    this.diveButton.disabled = true
    this.nextWorldButton = this.bind('nextWorld', 'nextWorld', dispatch)
    const reset = this.bind('resetView', 'reset', dispatch)
    this.feedButton = this.bind('eventLog', 'log', dispatch)
    this.feedBadge = element('span', 'badge')
    this.feedBadge.hidden = true
    this.feedButton.append(this.feedBadge)
    const help = this.bind('help', 'help', dispatch)

    root.append(
      this.playButton,
      this.slowerButton,
      this.speedText,
      this.fasterButton,
      this.darkButton,
      this.overlayButton,
      zoomOut,
      zoomIn,
      this.diveButton,
      this.nextWorldButton,
      reset,
      this.feedButton,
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
    if (state.lagging && !state.paused) {
      setText(this.speedText, `${speedLabel(state.speed, false)}›${coarseRate(state.effective)}`)
      this.speedText.classList.add('lagging')
      this.speedText.dataset.tip = LAG_TIP(coarseRate(state.effective), state.speed)
    } else {
      setText(this.speedText, speedLabel(state.speed, state.paused))
      this.speedText.classList.remove('lagging')
      delete this.speedText.dataset.tip
    }
    this.slowerButton.disabled = !state.canSlower
    this.fasterButton.disabled = !state.canFaster
    this.diveButton.disabled = !state.canDive
    if (this.nextAvailable !== state.canNext) {
      this.nextAvailable = state.canNext
      this.nextWorldButton.disabled = !state.canNext
      if (state.canNext) {
        this.decorate(this.nextWorldButton, ACTION_LABELS.nextWorld.label, 'nextWorld')
      } else {
        this.nextWorldButton.dataset.tip = NO_HABITABLE_TIP
      }
    }
    this.darkButton.setAttribute('aria-pressed', String(state.darkMatter))
    this.overlayButton.setAttribute('aria-pressed', String(state.planetOverlay))
  }

  pulseNextWorld(): void {
    this.nextWorldButton.classList.remove('btn-nudge')
    void this.nextWorldButton.offsetWidth
    this.nextWorldButton.classList.add('btn-nudge')
  }

  setFeedBadge(unread: number): void {
    this.feedBadge.hidden = unread === 0
    setText(this.feedBadge, unread > 0 ? String(Math.min(unread, 99)) : '')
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
