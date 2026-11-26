import { readFileSync, writeFileSync, readdirSync } from 'fs'
const D = import.meta.dir
const css = readFileSync(D + '/style.css', 'utf8')
const js = readdirSync(D + '/js').filter((f) => f.endsWith('.js')).sort().map((f) => readFileSync(D + '/js/' + f, 'utf8')).join('\n')
let page = readFileSync(D + '/page.html', 'utf8').replace('{{CSS}}', () => css).replace('{{JS}}', () => js)
page = page.replace(/\{\{img:(\w+)\}\}/g, (_, n) => 'data:image/jpeg;base64,' + readFileSync(D + '/img/' + n + '.jpg').toString('base64'))
const out = D + '/../civ-mocks.html'
writeFileSync(out, page)
writeFileSync(D + '/preview.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>:root{padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style></head><body>' + page + '</body></html>')
writeFileSync(D + '/check.js', js)
console.log('bytes', page.length)
