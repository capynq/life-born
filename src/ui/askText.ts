/* The words of a question on the card (LB-9 C5, LB-135). */
export const LET_THEM_DECIDE = 'Let them decide'

export const ASK_TEXT = {
  decided: 'They chose for themselves',
  letTip: 'The clock runs on · they choose as if no one watched',
} as const

const COUNTED: Readonly<Record<string, string>> = { 'even odds': '1 in 2' }

/* "2 in 5" as "2 times in 5"; "never" and "almost surely" stand before the verb. */
export function aloneTip(odds: string): string {
  const parts = /^(\d+) in (\d+)$/.exec(COUNTED[odds] ?? odds)
  return parts === null
    ? `If you leave it to them, they ${odds} choose this`
    : `If you leave it to them, they choose this ${parts[1]} ${parts[1] === '1' ? 'time' : 'times'} in ${parts[2]}`
}

export function signTip(civ: string, title: string): string {
  return `${civ} · ${title} · show the question`
}

export function sentText(label: string): string {
  return `Sent · ${label}`
}

export function otherAskTip(civ: string, title: string, left: string): string {
  return `${civ} · ${title} · ${left}`
}
