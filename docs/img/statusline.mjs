// Draws docs/img/statusline-*.svg with the status line's own code, so the pictures match what people see.
// Run it after a change to bundles/gandalf/statusline: node docs/img/statusline.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { layout, visible } from '../../bundles/gandalf/statusline/layout.js'
import { themes } from '../../bundles/gandalf/statusline/themes.js'
import { runs } from '../../bundles/gandalf/statusline/tree.js'

const register = readFileSync(new URL('../../bundles/gandalf/statusline/register.js', import.meta.url), 'utf8')
const limit = name => Number(register.match(new RegExp(`const ${name} = (\\d+)`))[1])

const PLAIN = '#d0d0d0'
const CELL = 8.4
const LINE = 22
const PAD = 14
const COLUMNS = 104

const BASE = {
  email: 'gandalf@example.com', model: 'Opus 5.6', path: '~/projects/moria', branch: 'main', warnAt: limit('WARN_AT'), handoffAt: limit('HANDOFF_AT'),
  fiveHour: { used: 28, resetsAt: '18:40' }, week: { used: 41, resetsAt: 'Thu' },
  used: { SKILL: ['frodo:tdd'], AGENT: ['gandalf:reviewer'], MCP: [] },
}
const SCENES = [
  { file: 'statusline-default', theme: 'default', columns: 120, data: { tokens: 42000 } },
  { file: 'statusline-matrix', theme: 'matrix', data: { tokens: 42000 } },
  { file: 'statusline-fallout', theme: 'fallout', data: { tokens: 42000 } },
  { file: 'statusline-handoff', theme: 'fallout', data: { tokens: Math.round(BASE.handoffAt * 1.04), fiveHour: { used: 74 }, used: { SKILL: ['recap'], AGENT: [], MCP: [] } } },
]

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function picture(theme, data, columns = COLUMNS) {
  const rows = layout(themes[theme], { ...BASE, ...data }, { columns, maxRows: 5, seed: 7 }).split('\n')
  const width = Math.round(columns * CELL + PAD * 2)
  const height = rows.length * LINE + PAD * 2
  const lines = rows.map((row, index) => {
    let column = 0
    return runs(row).map(({ text, color, weight }) => {
      // SVG drops spaces at a run's edges, so leave them out and move the start instead
      const start = column + text.length - text.trimStart().length
      const x = (PAD + start * CELL).toFixed(1)
      const cells = visible(text.trim())
      column += visible(text)
      if (cells === 0) return ''
      // Each run is stretched to its cells, so columns line up in any font
      return `<text x="${x}" y="${PAD + index * LINE + 15}" fill="${color ?? PLAIN}" textLength="${(cells * CELL).toFixed(1)}"`
        + ` lengthAdjust="spacingAndGlyphs"${weight ? ' font-weight="bold"' : ''}>${escape(text.trim())}</text>`
    }).join('')
  }).join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"`
    + ` font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="14">\n`
    + `<rect width="100%" height="100%" rx="10" fill="#000"/>\n${lines}\n</svg>\n`
}

for (const { file, theme, data, columns } of SCENES) {
  writeFileSync(new URL(`${file}.svg`, import.meta.url), picture(theme, data, columns))
}
