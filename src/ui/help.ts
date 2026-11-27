import { element, iconButton } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'
import { CLOSE_TIP } from './actions'
import { CONTROL_GROUPS, COSMOS_CONTROLS, START_HERE } from './helpData'
import { controlRows, legendRows } from './helpRows'
import { GUIDE_IDS, GUIDES } from './guides'
import { HELP_GROUP_TITLES, helpGroupIds, helpGroupView, readHelpGroupState, toggleHelpGroup, viewerStorage, writeHelpGroupState, type HelpGroupId, type HelpGroupState } from './helpGroups'

export { CONTROL_GROUPS, COSMOS_CONTROLS, CONTROLS, START_HERE, type ControlGroupId } from './helpData'
export { LEGEND } from './legendData'
export { HELP_GROUPS_KEY, HELP_GROUP_TITLES, defaultHelpGroupState, helpGroupIds, helpGroupView, readHelpGroupState, toggleHelpGroup, viewerStorage, writeHelpGroupState, type HelpGroupId, type HelpGroupState } from './helpGroups'

export interface HelpHandlers {
  onShowTips(): void
  onOpen?(): void
  onClose?(): void
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function nextFocusIndex(count: number, current: number, backwards: boolean): number {
  if (count === 0) {
    return -1
  }
  if (current < 0 || current >= count) {
    return backwards ? count - 1 : 0
  }
  if (backwards) {
    return current === 0 ? count - 1 : current - 1
  }
  return current === count - 1 ? 0 : current + 1
}

/* Help is the index of the [?] guides (LB-124 guides): one button per guide; the guide control on #ui opens it and closes Help. */
function guideIndex(): HTMLElement {
  const wrap = element('section', 'help-start help-guides')
  const list = element('div', 'help-guide-list')
  for (const id of GUIDE_IDS) {
    const button = element('button', 'btn-text help-guide', GUIDES[id].title)
    button.type = 'button'
    button.dataset.guide = id
    list.append(button)
  }
  wrap.append(element('h3', 'help-start-title', 'Guides'), element('p', 'help-guides-note', 'Pictures of each panel and what its parts mean. Every panel has a [?] button, and / opens the guide of the panel under the pointer.'), list)
  return wrap
}

export class HelpOverlay {
  private readonly parent: HTMLElement
  private readonly root: HTMLDivElement
  private readonly panel: HTMLElement
  private readonly closeButton: HTMLButtonElement
  private readonly storage: Storage | null
  private readonly handlers: HelpHandlers
  private readonly paints = new Map<string, () => void>()
  private groupState: HelpGroupState = {}
  private opener: HTMLElement | null = null
  private open = false

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') {
      return
    }
    event.preventDefault()
    const stops = [...this.panel.querySelectorAll<HTMLElement>(FOCUSABLE)]
    const current = stops.indexOf(document.activeElement as HTMLElement)
    const next = nextFocusIndex(stops.length, current, event.shiftKey)
    stops[next]?.focus()
  }

  constructor(parent: HTMLElement, handlers: HelpHandlers, storage: Storage | null = viewerStorage(), tipLayer: TipLayer | null = null) {
    this.parent = parent
    this.storage = storage
    this.handlers = handlers
    this.root = element('div', 'modal')
    this.root.addEventListener('click', (event) => {
      if (event.target === this.root) {
        this.close()
      }
    })

    this.panel = element('div', 'panel help')
    this.panel.setAttribute('role', 'dialog')
    this.panel.setAttribute('aria-modal', 'true')
    this.panel.setAttribute('aria-labelledby', 'help-title')
    const head = element('div', 'card-head')
    const title = element('div', 'title', 'Life-Born · help')
    title.id = 'help-title'
    head.append(title)
    this.closeButton = iconButton('close', CLOSE_TIP)
    this.closeButton.dataset.tip = CLOSE_TIP
    if (tipLayer !== null) {
      attachElementTip(tipLayer, this.closeButton, false)
    }
    this.closeButton.addEventListener('click', () => {
      this.close()
    })
    head.append(this.closeButton)

    const ids = helpGroupIds()
    this.groupState = readHelpGroupState(storage, ids)
    const bodies: Record<string, () => HTMLElement> = {
      cosmos: () => controlRows(COSMOS_CONTROLS),
      legend: () => legendRows(),
    }
    for (const group of CONTROL_GROUPS) {
      bodies[group.id] = () => controlRows(group.entries)
    }
    const start = element('section', 'help-start')
    start.append(element('h3', 'help-start-title', 'Start here'), controlRows(START_HERE))
    this.panel.append(head, start, guideIndex(), ...ids.map((id) => this.section(id, bodies[id]())))

    const footer = element('div', 'card-actions')
    const expand = element('button', 'btn-text', 'Expand all')
    expand.type = 'button'
    expand.addEventListener('click', () => {
      this.expandAll()
    })
    const tips = element('button', 'btn-text', 'Show tips again')
    tips.type = 'button'
    tips.addEventListener('click', () => {
      handlers.onShowTips()
    })
    footer.append(expand, tips)
    this.panel.append(footer)

    this.root.append(this.panel)
  }

  get isOpen(): boolean {
    return this.open
  }

  toggle(): void {
    if (this.open) {
      this.close()
    } else {
      this.show()
    }
  }

  close(): void {
    if (!this.open) {
      return
    }
    this.open = false
    this.root.remove()
    document.removeEventListener('keydown', this.onKey, true)
    const opener = this.opener
    this.opener = null
    if (opener !== null && opener.isConnected) {
      opener.focus({ preventScroll: true })
    }
    this.handlers.onClose?.()
  }

  private show(): void {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    this.open = true
    this.handlers.onOpen?.()
    this.parent.append(this.root)
    document.addEventListener('keydown', this.onKey, true)
    this.closeButton.focus({ preventScroll: true })
  }

  private expandAll(): void {
    this.groupState = Object.fromEntries(Object.keys(this.groupState).map((id) => [id, true]))
    writeHelpGroupState(this.storage, this.groupState)
    for (const paint of this.paints.values()) {
      paint()
    }
  }

  private section(id: HelpGroupId, body: HTMLElement): HTMLElement {
    const wrap = element('section', 'help-section')
    const bodyId = `help-group-${id}`
    const heading = element('h3', 'help-group-heading')
    const head = element('button', 'help-group-head')
    head.type = 'button'
    head.setAttribute('aria-controls', bodyId)
    const chevron = element('span', 'help-chevron')
    chevron.setAttribute('aria-hidden', 'true')
    head.append(chevron, element('span', 'help-group-title', HELP_GROUP_TITLES[id]))
    heading.append(head)
    body.id = bodyId
    body.classList.add('help-group-body')
    const paint = (): void => {
      const view = helpGroupView(this.groupState[id] === true)
      head.setAttribute('aria-expanded', view.expanded)
      chevron.textContent = view.chevron
      body.hidden = view.hidden
    }
    this.paints.set(id, paint)
    const flip = (): void => {
      this.groupState = toggleHelpGroup(this.groupState, id)
      writeHelpGroupState(this.storage, this.groupState)
      paint()
    }
    head.addEventListener('click', flip)
    head.addEventListener('keydown', (event) => {
      if (event.key === ' ' && !event.repeat) {
        event.preventDefault()
        flip()
      }
    })
    paint()
    wrap.append(heading, body)
    return wrap
  }
}
