import { cardCase } from './cardCase'
import type { CardNaming } from './describe'
import { setText } from './dom'
import type { InfoCardHandlers } from './infoCard'
import type { CardDom } from './infoCardDom'
import { nameWriteOf, type NameEditOutcome } from './nameEdit'

/* The card's title row: a plain title, or a name the player can rename, beside or beneath the body's designation. */
export class CardTitle {
  naming: CardNaming | undefined
  private namingKey = ''

  constructor(
    private readonly dom: CardDom,
    private readonly handlers: Pick<InfoCardHandlers, 'onRenameStart' | 'checkName' | 'onRename'>,
  ) {}

  cancel(): void {
    if (!this.dom.edit.active) {
      return
    }
    this.dom.edit.close()
    this.dom.nameButton.hidden = false
  }

  begin(): void {
    const naming = this.naming
    if (this.dom.edit.active || naming === undefined || !naming.editable) {
      return
    }
    this.handlers.onRenameStart()
    this.dom.nameButton.hidden = true
    this.dom.edit.open(naming.name, naming.generated, {
      validate: (text) => this.handlers.checkName(text),
      commit: (text): NameEditOutcome => {
        const result = this.handlers.onRename(text)
        if (result.ok) {
          this.dom.nameButton.hidden = false
          return { ok: true }
        }
        return { ok: false, reason: result.reason }
      },
      cancel: () => {
        this.dom.nameButton.hidden = false
      },
    })
  }

  show(title: string, naming: CardNaming | undefined): void {
    if (naming === undefined) {
      this.plain(title)
    } else {
      this.showNaming(title, naming)
    }
  }

  showNaming(title: string, naming: CardNaming | undefined): void {
    this.naming = naming
    if (naming === undefined) {
      this.clear()
      this.plain(title)
      return
    }
    const beneath = naming.beneath !== undefined
    const key = `${beneath}|${naming.editable}|${naming.tag}`
    if (key !== this.namingKey) {
      this.namingKey = key
      this.place(beneath, naming)
    }
    this.dom.titleText.hidden = !beneath
    setText(this.dom.titleText, beneath ? cardCase(title) : '')
    if (beneath) {
      setText(this.dom.beneathText, ` · ${cardCase(naming.beneath ?? '')}`)
    }
    const written = nameWriteOf(this.dom.edit.active, naming.name)
    if (written !== undefined) {
      setText(this.dom.nameText, written)
    }
    setText(this.dom.tagNode, naming.tag)
  }

  private place(beneath: boolean, naming: CardNaming): void {
    this.dom.nameButton.hidden = !naming.editable
    this.dom.nameHost.hidden = false
    this.dom.tagNode.hidden = naming.tag === ''
    if (beneath) {
      this.dom.subtitle.replaceChildren(this.dom.nameHost, this.dom.beneathText, this.dom.tagNode)
      this.dom.subtitle.hidden = false
    } else {
      this.dom.subtitle.hidden = true
      this.dom.title.replaceChildren(this.dom.titleText, this.dom.nameHost, this.dom.tagNode)
    }
  }

  private clear(): void {
    this.namingKey = ''
    this.naming = undefined
    this.cancel()
    this.dom.subtitle.hidden = true
    this.dom.title.replaceChildren(this.dom.titleText)
    this.dom.titleText.hidden = false
  }

  private plain(text: string): void {
    this.cancel()
    this.clear()
    setText(this.dom.titleText, cardCase(text))
  }
}
