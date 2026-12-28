// Turns the session's figures into the status line's rows. No Claude Code calls here, so tests can use it directly.
const RESET = '\u001b[0m'
const GAUGE = 20

// Removes control characters, so names from the session can't style or move the terminal
const clean = text => String(text).replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
// Emoji take two cells in a terminal
export const visible = text => [...text.replace(/\u001b\[[0-9;]*m/g, '')]
  .reduce((cells, char) => cells + (/\p{Emoji_Presentation}/u.test(char) ? 2 : 1), 0)

// A small seeded generator: the rain holds still between updates and changes with each one
function seeded(seed) {
  let state = (seed * 2654435761 + 1) >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Where the session is open. A long path loses its first folders, because the last ones tell sessions apart
function place({ path, branch }, room) {
  const suffix = branch ? ` (${clean(branch)})` : ''
  const folders = clean(path).split('/')
  let short = folders.join('/')
  while (visible(short + suffix) > room && folders.length > 1) {
    folders.shift()
    short = `…/${folders.join('/')}`
  }
  const text = short + suffix
  return visible(text) > room ? `${text.slice(0, Math.max(0, room - 1))}…` : text
}

// Puts the segments one after another and starts a new row before one would pass the edge
function wrap(segments, width) {
  const rows = []
  for (const segment of segments) {
    const joined = rows.length ? `${rows.at(-1)} · ${segment}` : segment
    if (rows.length && visible(joined) <= width) rows[rows.length - 1] = joined
    else rows.push(segment)
  }
  return rows
}

// The first status line: everything in a row or two, with emoji for titles
function compact(theme, data, { columns, maxRows }) {
  const paint = (tint, text) => `${tint}${text}${RESET}`
  const severity = used => (used >= 90 ? theme.bad : used >= 70 ? theme.warn : theme.ok)
  const left = used => paint(severity(used), `${Math.max(0, 100 - Math.floor(used))}% left`)
  const { tokens, warnAt, handoffAt, fiveHour, week } = data

  const width = columns > 0 ? columns - 4 : Infinity
  const segments = []
  if (data.path) segments.push(`📂 ${place(data, width - 3)}`)
  if (data.email) segments.push(`👤 ${clean(data.email)}`)
  if (data.model) segments.push(`🤖 ${clean(data.model)}`)
  const isExitDue = tokens !== undefined && tokens >= Math.min(warnAt, handoffAt)
  if (tokens !== undefined) {
    const isOver = tokens >= handoffAt
    const filled = Math.min(theme.gauge, Math.floor(tokens * theme.gauge / handoffAt))
    const gauge = theme.on.repeat(filled) + theme.off.repeat(theme.gauge - filled)
    const note = isOver ? ` ${theme.notes.exit}` : isExitDue ? ` ${theme.notes.plan}` : ''
    segments.push(`🧠 ${paint(isOver ? theme.bad : isExitDue ? theme.warn : theme.ok,
      `${gauge} ${Math.floor(tokens / 1000)}k/${Math.floor(handoffAt / 1000)}k${note}`)}`)
  }
  if (fiveHour) segments.push(`⏳ 5h ${left(fiveHour.used)}${fiveHour.resetsAt ? ` (resets ${fiveHour.resetsAt})` : ''}`)
  if (week) segments.push(`📅 week ${left(week.used)}${week.resetsAt ? ` (resets ${week.resetsAt})` : ''}`)

  const used = Object.entries(data.used).filter(([, names]) => names.length > 0)
    .map(([kind, names]) => `${theme.used[kind]} ${names.map(clean).join(', ')}`).join(' · ')
  const exit = isExitDue ? ['📋 copy: /spells-base:handoff'] : []
  const figures = wrap(segments, width)
  const rows = [...figures, used || theme.notes.none, ...exit]
  if (rows.length <= maxRows) return rows.join('\n')
  // Where rows are short, the list of used tools goes first and the handoff command stays
  return [...figures.slice(0, maxRows - exit.length), ...exit].join('\n')
}

export function layout(theme, data, { columns = 0, maxRows = 5, seed = 0 } = {}) {
  if (theme.isCompact) return compact(theme, data, { columns, maxRows })
  const { titles, notes } = theme
  const paint = (tint, text) => `${tint}${text}${RESET}`
  const severity = used => (used >= 90 ? theme.bad : used >= 70 ? theme.warn : theme.ok)
  const gauge = (share, tint) => {
    const filled = Math.floor(Math.min(1, Math.max(0, share)) * GAUGE)
    return paint(tint, theme.on.repeat(filled)) + paint(theme.frame, theme.off.repeat(GAUGE - filled))
  }
  // The context and week titles share one width, so their gauges align
  const titleWidth = Math.max(titles.context.length, titles.week.length)
  const title = text => paint(theme.dim, text) + ' '.repeat(titleWidth - text.length)

  // A two-cell gap goes before the filler, and a margin keeps a full row from being cut
  const width = columns > 0 ? columns - 4 : Infinity
  const rows = []
  const account = []
  if (data.email) account.push(paint(theme.high, clean(data.email)))
  if (data.path) {
    const before = [...account, `${titles.path} `].join(theme.separator)
    const room = width - visible(`${theme.label(titles.account)} ${before}`)
    account.push(`${paint(theme.dim, titles.path)} ${paint(theme.text, place(data, room))}`)
  }
  if (account.length > 0) rows.push({ id: 'account', left: account.join(paint(theme.frame, theme.separator)) })

  let context = ''
  let isExitDue = false
  if (data.tokens !== undefined) {
    const { warnAt, handoffAt } = data
    isExitDue = data.tokens >= Math.min(warnAt, handoffAt)
    const isOver = data.tokens >= handoffAt
    const tint = isOver ? theme.bad : isExitDue ? theme.warn : theme.ok
    const note = isOver ? ` ${notes.exit}` : isExitDue ? ` ${notes.plan}` : ''
    const count = `${Math.floor(data.tokens / 1000)}k/${Math.floor(handoffAt / 1000)}k${note}`
    context = `${title(titles.context)} ${gauge(data.tokens / handoffAt, tint)} ${paint(tint, count)}`
  }
  rows.push({ id: 'model', left: data.model ? paint(theme.high, clean(data.model)) : '', right: context })

  // Quota gauges show what is left, so they drain with use
  const left = used => Math.max(0, 100 - Math.floor(used))
  const quota = used => `${gauge(left(used) / 100, severity(used))} ${paint(severity(used), `${left(used)}%`)}`
  const { fiveHour, week } = data
  const resets = at => (at ? ` ${paint(theme.dim, titles.reset)} ${paint(theme.text, at)}` : '')
  if (fiveHour || week) {
    rows.push({
      id: 'quota',
      left: fiveHour ? `${paint(theme.dim, titles.fiveHour)} ${quota(fiveHour.used)}${resets(fiveHour.resetsAt)}` : '',
      right: week ? `${title(titles.week)} ${quota(week.used)}${resets(week.resetsAt)}` : '',
    })
  }

  const used = Object.entries(data.used).filter(([, names]) => names.length > 0)
    .map(([kind, names]) => `${kind} ${names.map(clean).join(', ')}`).join(' ┃ ')
  rows.push({ id: 'used', left: paint(theme.text, used || notes.none) })
  if (isExitDue) rows.push({ id: 'exit', left: paint(theme.warn, 'copy: /spells-base:handoff') })

  // Where rows are short, the least important go first and the handoff command stays
  const kept = [...rows]
  for (const id of ['used', 'quota', 'account', 'model']) {
    if (kept.length > maxRows) kept.splice(0, kept.length, ...kept.filter(row => row.id !== id))
  }

  // Right cells start in one column, after the widest left cell that has one beside it
  const column = Math.max(0, ...kept.filter(row => row.right).map(row => visible(row.left)))
  return kept.map((row, index) => {
    const cells = row.right && row.left
      ? row.left + ' '.repeat(column - visible(row.left)) + paint(theme.frame, theme.separator) + row.right
      : row.left || row.right || ''
    const line = `${theme.label(titles[row.id])} ${cells}`
    const space = columns > 0 ? width - visible(line) - 2 : 0
    return space > 0 ? `${line}  ${theme.filler(space, seeded(seed * 8 + index))}` : line
  }).join('\n')
}
