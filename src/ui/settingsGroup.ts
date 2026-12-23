import { element } from './dom'
import { SETTINGS_GROUPS } from './settingsText'

/* One column of the settings: its heading and its rows. */
export function settingsGroup(part: keyof typeof SETTINGS_GROUPS, rows: readonly HTMLElement[]): HTMLElement {
  const section = element('div', 'settings-section')
  section.dataset.guidePart = part
  section.append(element('div', 'settings-group', SETTINGS_GROUPS[part]), ...rows)
  return section
}
