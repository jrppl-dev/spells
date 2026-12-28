// Lets the profile and handoff skills continue on another account in the same terminal tab.
// This session lends its terminal to the new one, waits, and closes after it.
const TOOL = 'switch_profile'
const NAME = /^[a-z0-9-]+$/
// These name or reach the waiting session, so the new one must not get them
const SESSION_VARIABLES = [
  'CLAUDE_CODE_CHILD_NOTES_DIR',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_LAUNCHED_BY_SESSION_IDS',
  'CLAUDE_CODE_MESSAGING_SOCKET',
  'CLAUDE_CODE_MESSAGING_TOKEN',
]

let typed = ''
let pending
// Set in a session that another one opened. It reports here: that it opened, and later where to go next.
// So a second switch goes through the first session again, and no more than two are ever open
let reportFile

const isName = text => typeof text === 'string' && NAME.test(text)
const isTarget = ({ profile, slug } = {}) => isName(profile) && (slug === undefined || isName(slug))

// Only words like "profile work" count, so "profile lock work" doesn't switch
export function asksFor(prompt, profile) {
  return new RegExp(`(^|[\\s:/])profile\\s+${profile}(?![a-z0-9-])`, 'i').test(prompt)
}

export function commandFor({ profile, slug }) {
  const start = profile === 'default' ? 'env -u CLAUDE_CONFIG_DIR' : `CLAUDE_CONFIG_DIR="$HOME/.claude-${profile}"`
  return `${start} claude${slug ? ` "resume ${slug}"` : ''}`
}

export function argumentsFor({ profile, slug }, { home, report, dropped }) {
  return [
    'env',
    ...['CLAUDE_CONFIG_DIR', ...dropped].flatMap(name => ['-u', name]),
    `SPELLS_SWITCH_REPORT=${report}`,
    ...(profile === 'default' ? [] : [`CLAUDE_CONFIG_DIR=${home}/.claude-${profile}`]),
    'claude',
    ...(slug ? [`resume ${slug}`] : []),
  ]
}

// Claude Code puts the `env` of the profile's settings in its own environment, where the new session would find it.
// Without PATH the new session could not start
async function readDroppedVariables($) {
  const { env = {} } = await $.settings.read({ source: 'user' })
  return [...SESSION_VARIABLES, ...Object.keys(env).filter(name => /^\w+$/.test(name) && name !== 'PATH')]
}

async function refusalFor($, target) {
  if (!isTarget(target)) return 'Profile and slug take only lowercase letters, digits and "-".'
  const { profile, slug } = target
  if (!asksFor(typed, profile)) return `The user's last message did not ask for "profile ${profile}". Give the command instead.`
  if (profile !== 'default' && !(await $.fs.exists(`${await $.env.get('HOME')}/.claude-${profile}`))) return `There is no profile "${profile}".`
  if (slug && !(await $.fs.exists(`${await $.session.root()}/.handoffs/${slug}.md`))) return `There is no note "${slug}". Save it first.`
  return undefined
}

// Resolves with the new session's report, or undefined when it did not open or did not end well
async function runSession($, target, places) {
  try {
    const { exitCode } = await $.process.run(argumentsFor(target, places), { cwd: places.root, terminal: true })
    return exitCode === 0 ? JSON.parse(await $.fs.read(places.report)) : undefined
  } catch (error) {
    $.ui.log(`profile switch: ${error}`, { to: 'debug' })
    return undefined
  } finally {
    await $.fs.remove(places.report).catch(() => {})
  }
}

async function lendTerminal($, first) {
  const places = {
    home: await $.env.get('HOME'),
    root: await $.session.root(),
    report: `${(await $.env.get('TMPDIR')) || '/tmp'}/spells-switch-${await $.session.id()}.json`,
    dropped: await readDroppedVariables($),
  }
  let target = first
  while (isTarget(target)) {
    const report = await runSession($, target, places)
    if (!report) {
      $.ui.log(`The session on profile "${target.profile}" did not open or stopped early, so you are back in this one. To try again, run in a terminal, from ${places.root}: ${commandFor(target)}`)
      return
    }
    target = report.next
  }
  await $.command.run({ command: 'exit' })
}

async function leaveFor($, target) {
  if (!reportFile) return lendTerminal($, target)
  await $.fs.write(reportFile, JSON.stringify({ next: target }))
  await $.command.run({ command: 'exit' })
}

export function register(on) {
  // Only a terminal can be lent. Elsewhere the skills find no tool and give the command
  on('session.start', { surface: 'terminal' }, async ($, e, next) => {
    const started = await next(e)
    reportFile = await $.env.get('SPELLS_SWITCH_REPORT')
    if (reportFile) await $.fs.write(reportFile, '{}')
    await $.tool.register({
      name: TOOL,
      description: 'Continues on another account profile in this terminal tab once the turn ends, then closes this session. Only for the profile and handoff skills, when the user asked for that profile.',
      inputSchema: {
        type: 'object',
        properties: {
          profile: { type: 'string', description: 'Profile name, or "default"' },
          slug: { type: 'string', description: 'The handoff note to resume. Leave out without a note' },
        },
        required: ['profile'],
      },
      isDeferred: false,
    })
    return started
  })

  // Messages from other sessions, plugins and schedules clear the request: only the person at the prompt can ask
  on('prompt.submit', ($, e, next) => {
    typed = e.origin.kind === 'composer' && !e.isMeta ? e.text : ''
    if (pending) $.ui.toast(`Switch to profile "${pending.profile}" cancelled by a new message.`)
    pending = undefined
    return next(e)
  })

  on('tool.run', { tool: 'mcp__spells-base__switch_profile' }, async ($, e) => {
    const target = { profile: e.profile, slug: e.slug }
    const refusal = e.agentId === undefined ? await refusalFor($, target) : 'Only the main session can switch.'
    if (refusal) return { deny: refusal }
    pending = target
    return { result: `Switching to profile "${target.profile}" when this turn ends. End it now, in one short line.` }
  })

  on('turn.complete', async ($, e, next) => {
    const completed = await next(e)
    if (e.agentId !== undefined) return completed
    const target = pending
    pending = undefined
    if (target && e.reason === 'answer') {
      // Not awaited: the turn has to end before the terminal can be lent
      leaveFor($, target).catch(error => {
        $.ui.log(`Could not switch (${error}). Run in a terminal, from the project folder: ${commandFor(target)}`)
      })
    }
    return completed
  })
}
