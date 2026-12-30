// Draws the status line and adds /statusline-theme. Costs no model tokens.
// It sits under the prompt in the terminal and above it in the desktop app.
import { layout } from './layout.js'
import { DEFAULT_THEME, isTheme, themes } from './themes.js'
import { tree } from './tree.js'

const COMMAND = 'statusline-theme'
const THEME_KEY = 'statusline-theme'
// Every turn re-sends the whole context, so these are tokens, not a share of the model's window
const WARN_AT = 200000
const HANDOFF_AT = 300000
const CHECK_MS = 2000
const EMAIL_TRIES = 5
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

let theme = DEFAULT_THEME
let folder
let emailTries = 0
const figures = {}
let used = { SKILL: [], AGENT: [], MCP: [] }
let lastMessage
let seed = 0

const positive = (text, fallback) => (Number(text) > 0 ? Number(text) : fallback)
const add = (kind, name) => {
  if (name && !used[kind].includes(name)) used[kind].push(name)
}

// claude-opus-5-6 reads as Opus 5.6; any other name stays as it is
export function modelName(id) {
  return id.replace(/^claude-([a-z])([a-z]*)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?=\[|$)/, (_, first, rest, major, minor) =>
    `${first.toUpperCase()}${rest} ${major}${minor ? `.${minor}` : ''}`)
}

function clock(iso) {
  const date = new Date(iso ?? NaN)
  if (Number.isNaN(date.getTime())) return undefined
  return [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, '0')).join(':')
}

// The weekly quota resets on one of the next seven days, so its weekday says when
const weekday = iso => DAYS[new Date(iso ?? NaN).getDay()]

function quota(limits, kind, readReset) {
  const limit = limits.find(entry => entry.kind === kind)
  return limit && { used: limit.percentUsed, resetsAt: readReset(limit.resetsAt) }
}

// Only the signed-in email is taken from Claude Code's own settings file.
// Claude Code may be writing that file, so a failed read is tried again. The limit is for people who aren't signed in
async function readEmail($) {
  emailTries++
  try {
    const folder = (await $.env.get('CLAUDE_CONFIG_DIR')) || (await $.env.get('HOME'))
    const email = JSON.parse(await $.fs.read(`${folder}/.claude.json`)).oauthAccount?.emailAddress
    return typeof email === 'string' ? email : undefined
  } catch {
    return undefined
  }
}

function forget() {
  used = { SKILL: [], AGENT: [], MCP: [] }
  lastMessage = undefined
}

// Collects the skills, agents and MCP servers used since the last read
async function readUsed($) {
  let messages = await $.session.messages(lastMessage ? { after: lastMessage } : { last: 4096 })
  // The last message is gone after a compaction, so read from the start again
  if (!Array.isArray(messages)) messages = await $.session.messages({ last: 4096 })
  if (!Array.isArray(messages)) return
  for (const { toolUses = [] } of messages) {
    for (const { tool, input } of toolUses) {
      if (tool === 'Skill') add('SKILL', input?.skill)
      else if (tool === 'Agent' || tool === 'Task') add('AGENT', input?.subagent_type || 'general-purpose')
      else if (tool.startsWith('mcp__')) add('MCP', tool.split('__')[1])
    }
  }
  lastMessage = messages.at(-1)?.uuid ?? lastMessage
}

async function readTheme($) {
  const saved = await $.store.get(THEME_KEY)
  theme = isTheme(saved) ? saved : DEFAULT_THEME
}

async function readBranch($, folder) {
  try {
    return (await $.vcs.detect({ path: folder }))?.branch ?? undefined
  } catch {
    return undefined
  }
}

// The session's folder, which a `cd` in a command doesn't change, and its branch
async function readPlace($) {
  folder = await $.session.root()
  const home = await $.env.get('HOME')
  const isInHome = home && (folder === home || folder.startsWith(`${home}/`))
  figures.path = isInHome ? `~${folder.slice(home.length)}` : folder
  figures.branch = await readBranch($, folder)
}

// Another session may have changed the theme, and /cd moves this one. Redraws only after a change
async function followChanges($) {
  const { email } = figures
  const shown = theme
  await readTheme($)
  const isMoved = (await $.session.root()) !== folder
  if (isMoved) await readPlace($)
  if (!figures.email && emailTries < EMAIL_TRIES) figures.email = await readEmail($)
  if (isMoved || theme !== shown || figures.email !== email) $.ui.invalidate('ui.render')
}

// Changes `figures` in place: an update that is still waiting would write to a replaced object, and be lost
function measure({ context, rateLimits }) {
  Object.assign(figures, {
    tokens: context.tokens,
    fiveHour: quota(rateLimits, 'five_hour', clock),
    week: quota(rateLimits, 'seven_day', weekday),
  })
}

async function draw($, size) {
  const model = modelName(await $.session.model())
  return layout(themes[theme], { ...figures, model, used }, { ...size, seed })
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({
      name: COMMAND,
      description: 'Show or change the status line theme',
      argumentHint: `[${Object.keys(themes).join('|')}]`,
    })
    figures.email = await readEmail($)
    figures.warnAt = positive(await $.env.get('HANDOFF_WARN'), WARN_AT)
    figures.handoffAt = positive(await $.env.get('HANDOFF_AT'), HANDOFF_AT)
    await readTheme($)
    await readPlace($)
    measure(await $.session.usage())
    await readUsed($)
    $.ui.invalidate('ui.render')
    // No event says that another session changed the store, or that this one moved
    $.clock.every(CHECK_MS, () => followChanges($))
    return started
  })

  // /clear starts a new conversation in the same process
  on('classic.SessionStart', { source: 'clear' }, async ($, e, next) => {
    forget()
    figures.tokens = undefined
    $.ui.invalidate('ui.render')
    return next(e)
  })

  // Runs after each turn and when a quota moves
  on('session.measure', async ($, e, next) => {
    measure(e)
    seed++
    await readPlace($)
    await readUsed($)
    $.ui.invalidate('ui.render')
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const name = e.args.trim().toLowerCase()
    const names = Object.keys(themes)
    if (name === '') {
      const list = names.map(entry => (entry === theme ? `${entry} (active)` : entry)).join(', ')
      return { text: `Themes: ${list}. Change it with /${COMMAND} <name>`, isTextDisplayOnly: true }
    }
    if (!isTheme(name)) return { text: `No theme named "${name}". Available: ${names.join(', ')}`, isTextDisplayOnly: true }
    await $.store.set(THEME_KEY, name)
    theme = name
    $.ui.invalidate('ui.render')
    return { text: `Status line theme: ${name}`, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    // A status line from the person's own settings, or their organization's, wins
    if (e.props.text !== null || e.props.isManaged || figures.handoffAt === undefined) return next(e)
    const { columns, maxRows } = e.props
    if (maxRows < 1) return next(e)
    return next({ ...e, props: { ...e.props, text: await draw($, { columns, maxRows }) } })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const { hasSurvey, isCollapsed, bodyColumns, maxRows } = e.props
    if (e.surface !== 'desktop' || hasSurvey || isCollapsed || maxRows < 1 || figures.handoffAt === undefined) return next(e)
    // Two columns go to the padding; layout() keeps four of its own free
    const text = await draw($, { columns: bodyColumns + 2, maxRows: Math.min(maxRows, 5) })
    return tree($.ui.resolve(e), text)
  })
}
