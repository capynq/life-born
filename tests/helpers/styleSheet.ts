import { readdirSync, readFileSync } from 'node:fs'

const DIR = new URL('../../src/ui/', import.meta.url)

/* The HUD's whole style sheet as the page has it: style.css first, then the files beside it (lowCard.css and the rest). */
export const STYLE_CSS = ['style.css', ...readdirSync(DIR).filter((file) => file.endsWith('.css') && file !== 'style.css').sort()].map((file) => readFileSync(new URL(file, DIR), 'utf8')).join('\n')
