import type { SaveIndexEntry } from '../../save/format'
import { element, setText } from '../dom'
import { ageOf } from './keptCard'
import { hear } from './menuCard'
import { QUESTIONS, ROOM, ROOM_LINE_ID } from './menu.constants'
import type { MenuHands, MenuQuestion } from './menu.types'

/* The question in the place of a mode's card, over the picture of the universe that would go. */
export class RoomCard {
  readonly node = element('div', 'menu-card menu-room')
  readonly begin: HTMLButtonElement
  readonly back: HTMLButtonElement
  private readonly title = element('span', 'menu-card-title')
  private readonly line = element('span', 'menu-card-line')

  constructor(private readonly kept: readonly SaveIndexEntry[], hands: MenuHands) {
    const answer = (spot: 'begin' | 'back'): HTMLButtonElement => {
      const button = element('button', 'btn-text', ROOM[spot])
      button.type = 'button'
      hear(button, spot, hands)
      return button
    }
    this.back = answer('back')
    this.begin = answer('begin')
    this.node.setAttribute('role', 'alertdialog')
    this.node.setAttribute('aria-modal', 'true')
    this.line.id = ROOM_LINE_ID
    this.node.setAttribute('aria-describedby', ROOM_LINE_ID)
    const answers = element('div', 'menu-answers')
    answers.append(this.back, this.begin)
    this.node.append(this.title, this.line, answers)
  }

  show(question: MenuQuestion | null): void {
    this.node.hidden = question === null
    if (question !== null) {
      const { title, line } = QUESTIONS[question.kind]
      this.node.setAttribute('aria-label', title)
      this.node.dataset.mode = question.mode
      setText(this.title, title)
      setText(this.line, line(ageOf(this.kept[question.place])))
    }
  }
}
