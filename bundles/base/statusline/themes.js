// `default` is compact: emoji for titles, and layout.js puts everything in a row or two.
// Any other theme sets the colors by role, the row and gauge titles, the notes, the gauge glyphs, the separator,
// label() (row marker and title) and filler() (what fills a row to the terminal's edge).
// Colors are terminal colors 16 to 255; the desktop app can't draw 0 to 15.
const color = code => `\u001b[38;5;${code}m`
const bold = code => `\u001b[1;38;5;${code}m`
const RESET = '\u001b[0m'

const RAIN = [...'0101ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ7Z:']

// The first status line. Its text keeps the terminal's own color; only the figures are colored
const first = {
  isCompact: true,
  ok: color(34), warn: color(178), bad: color(160),
  gauge: 10, on: '▓', off: '░',
  used: { SKILL: '📚', AGENT: '🤝', MCP: '🔌' },
  notes: { exit: '🔴 handoff now', plan: '⚠ plan handoff', none: '🧰 none used' },
}

// Green on black: katakana "digital rain" fills each row, mostly dark with a few bright heads
const matrix = {
  frame: color(22), dim: color(28), text: color(46), high: bold(157), ok: color(46), warn: color(214), bad: color(196),
  on: '━', off: '━', separator: ' ┃ ',
  titles: { account: 'OPERATOR', model: 'CONSTRUCT', quota: 'UPLINK', used: 'PROGRAMS', exit: 'EXIT',
    context: 'SIGNAL', path: 'PATH', fiveHour: '5H', week: 'WEEK', reset: 'reset' },
  notes: { exit: '!! FIND AN EXIT', plan: '! PLAN HANDOFF', none: 'none loaded' },
  label: name => `${color(46)}▌${color(28)}${name.padEnd(10)}${RESET}`,
  filler(cells, random) {
    let out = ''
    for (let i = 0; i < cells; i++) {
      const shade = Math.floor(random() * 40)
      out += shade === 0 ? color(46) : shade < 5 ? color(28) : color(22)
      out += RAIN[Math.floor(random() * RAIN.length)]
    }
    return out + RESET
  },
}

// Amber phosphor terminal: "> " prompts, block gauges, quota as AP and HP, context as RADS, a dotted scanline
const fallout = {
  frame: color(94), dim: color(136), text: color(214), high: bold(222), ok: color(214), warn: color(226), bad: color(196),
  on: '█', off: '░', separator: ' | ',
  titles: { account: 'DWELLER', model: 'TERMINAL', quota: 'STATUS', used: 'PERKS', exit: 'EVAC',
    context: 'RADS', path: 'VAULT', fiveHour: 'AP', week: 'HP', reset: 'refill' },
  notes: { exit: '!! RADIATION CRITICAL', plan: '! RADS RISING', none: 'no perks equipped' },
  label: name => `${bold(222)}> ${color(136)}${name.padEnd(9)}${RESET}`,
  filler: cells => color(94) + '· '.repeat(Math.ceil(cells / 2)).slice(0, cells) + RESET,
}

export const DEFAULT_THEME = 'default'
export const themes = { default: first, matrix, fallout }
export const isTheme = name => typeof name === 'string' && Object.hasOwn(themes, name)
