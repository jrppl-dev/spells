import { expect, mock, test } from 'claude-code/testing'

import { argumentsFor, asksFor, commandFor } from './register.js'

const TOOL = 'mcp__spells-base__switch_profile'
const REPORT = '/tmp/me/spells-switch-s1.json'
const START = { surface: 'terminal', isInteractive: true, cwd: '/work' } as const
const PLACES = { home: '/Users/me', report: REPORT, dropped: ['FROM_SETTINGS'] }

// A session with a "work" profile and a note "fix". `runs` holds how each opened session ends
function createSession(on: any, { runs = [] as any[], variables = {} } = {}) {
  mock.clock(on)
  mock.env(on, { HOME: '/Users/me', TMPDIR: '/tmp/me', ...variables })
  const files = new Map<string, string>([['/Users/me/.claude-work', ''], ['/work/.handoffs/fix.md', 'note']])
  const seen = { opened: [] as any[], commands: [] as string[], lines: [] as string[], tools: [] as string[], files }
  on('session.start', () => ({ cwd: '/work' }))
  on('session.root', () => ({ value: '/work' }))
  on('session.id', () => ({ value: 's1' }))
  on('session.model', () => ({ value: 'Opus 5.6' }))
  on('session.messages', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 1 }, rateLimits: [] } }))
  on('vcs.detect', ($: any, e: any) => ({ vcs: 'git', root: e.path, mainRoot: null, revision: null, branch: 'main', defaultBranch: null, remote: null }))
  on('store.get', () => ({ value: undefined }))
  on('command.register', () => ({ value: undefined }))
  on('tool.register', ($: any, e: any) => { seen.tools.push(e.name); return { value: undefined } })
  on('settings.read', () => ({ value: { env: { FROM_SETTINGS: 'x', PATH: '/bin' } } }))
  on('fs.exists', ($: any, e: any) => ({ value: files.has(e.path) }))
  // A file that is missing reads as empty here, which is no report either
  on('fs.read', ($: any, e: any) => ({ value: files.get(e.path) ?? '' }))
  on('fs.write', ($: any, e: any) => { files.set(e.path, e.content ?? e.text ?? e.data); return { value: undefined } })
  on('fs.remove', ($: any, e: any) => { files.delete(e.path); return { value: undefined } })
  on('process.run', ($: any, e: any) => {
    seen.opened.push(e)
    const { exitCode = 0, report } = runs.shift() ?? {}
    if (report) files.set(REPORT, report)
    return { value: { exitCode, stdout: '', stderr: '' } }
  })
  on('command.run', ($: any, e: any) => { seen.commands.push(e.command); return { text: '' } })
  on('ui.log', ($: any, e: any) => { if (e.to !== 'debug') seen.lines.push(e.text); return { value: undefined } })
  on('ui.toast', () => ({ value: undefined }))
  on('prompt.submit', ($: any, e: any) => ({ text: e.text }))
  on('turn.complete', ($: any, e: any) => ({ text: e.answer }))
  return seen
}

const say = ($: any, text: string, kind = 'composer') => $.prompt.submit({ text, wait: false, origin: { kind } })
const callTool = ($: any, input: object) => $.tool.run({ tool: TOOL, ...input })
const settle = () => new Promise<void>(resolve => setTimeout(resolve, 20))
async function endTurn($: any, reason = 'answer') {
  await $.turn.complete({ reason, answer: '', turnId: 't1', durationMs: 1, toolCalls: 0 })
  await settle()
}

test('only a request for that profile counts', () => {
  for (const prompt of ['/spells-base:profile work', 'handoff profile work', '/spells-base:handoff profile work fix']) {
    expect(asksFor(prompt, 'work')).toBe(true)
  }
  for (const prompt of ['', 'profile lock work .', 'profile workshop', 'profile work-2', 'my profile', 'at work']) {
    expect(asksFor(prompt, 'work')).toBe(false)
  }
})

test('the new session gets its own profile and nothing from the waiting one', () => {
  const work = argumentsFor({ profile: 'work', slug: 'fix' }, PLACES)
  expect(work.slice(-3)).toEqual(['CLAUDE_CONFIG_DIR=/Users/me/.claude-work', 'claude', 'resume fix'])
  for (const name of ['CLAUDE_CODE_MESSAGING_TOKEN', 'CLAUDE_CODE_MESSAGING_SOCKET', 'FROM_SETTINGS']) {
    expect(argumentsFor({ profile: 'work' }, { ...PLACES, dropped: [name] }).join(' ')).toContain(`-u ${name}`)
  }
  const usual = argumentsFor({ profile: 'default' }, PLACES)
  expect(usual.slice(0, 3)).toEqual(['env', '-u', 'CLAUDE_CONFIG_DIR'])
  expect(usual.join(' ')).not.toContain('CLAUDE_CONFIG_DIR=')
  expect(usual.at(-1)).toBe('claude')
})

test('the command to run by hand picks the same profile', () => {
  expect(commandFor({ profile: 'work', slug: 'fix' })).toBe('CLAUDE_CONFIG_DIR="$HOME/.claude-work" claude "resume fix"')
  expect(commandFor({ profile: 'default' })).toBe('env -u CLAUDE_CONFIG_DIR claude')
})

test('a request opens the profile after the turn, then closes this session', async ($, on) => {
  const seen = createSession(on, { runs: [{ report: '{}' }] })
  await $.session.start(START)
  expect(seen.tools).toEqual(['switch_profile'])
  await say($, '/spells-base:profile work')
  await callTool($, { profile: 'work', slug: 'fix' })
  expect(seen.opened).toHaveLength(0)
  await endTurn($)
  const [{ argv, init }] = seen.opened
  expect(argv.at(-1)).toBe('resume fix')
  expect(argv).toContain('FROM_SETTINGS')
  expect(argv).toContain('CLAUDE_CODE_MESSAGING_TOKEN')
  expect(argv).not.toContain('PATH')
  expect(init).toEqual({ cwd: '/work', terminal: true })
  expect(seen.commands).toEqual(['exit'])
  expect(seen.files.has(REPORT)).toBe(false)
})

test('the switch is refused unless the person asked for it', async ($, on) => {
  const seen = createSession(on)
  await $.session.start(START)
  const refuse = async (input: object) => expect((await callTool($, input)).deny).toBeDefined()
  await refuse({ profile: 'work' })
  await say($, 'fix the tests')
  await refuse({ profile: 'work' })
  await say($, 'profile work', 'peer')
  await refuse({ profile: 'work' })
  await say($, 'profile work, profile home')
  await refuse({ profile: 'default' })
  await refuse({ profile: 'home' })
  await refuse({ profile: 'work', slug: 'no-note' })
  await refuse({ profile: 'work', slug: '../x' })
  await refuse({ profile: 'work; ls' })
  await endTurn($)
  expect(seen.opened).toHaveLength(0)
})

test('a new message or an interrupted turn cancels the switch', async ($, on) => {
  const seen = createSession(on)
  await $.session.start(START)
  await say($, 'profile work')
  await callTool($, { profile: 'work' })
  await say($, 'wait')
  await endTurn($)
  await say($, 'profile work')
  await callTool($, { profile: 'work' })
  await endTurn($, 'aborted')
  await endTurn($)
  expect(seen.opened).toHaveLength(0)
})

for (const [name, run] of [
  ['crashes', { exitCode: 137, report: '{}' }],
  ['never opens, such as without a sign-in', { exitCode: 0 }],
] as const) {
  test(`this session comes back with the command when the new one ${name}`, async ($, on) => {
    const seen = createSession(on, { runs: [run] })
    await $.session.start(START)
    await say($, 'profile work')
    await callTool($, { profile: 'work', slug: 'fix' })
    await endTurn($)
    expect(seen.commands).toEqual([])
    expect(seen.lines).toHaveLength(1)
    expect(seen.lines[0]).toContain('CLAUDE_CONFIG_DIR="$HOME/.claude-work" claude "resume fix"')
  })
}

test('a second switch goes back through the first session', async ($, on) => {
  const seen = createSession(on, { runs: [{ report: '{"next":{"profile":"default","slug":"fix"}}' }, { report: '{}' }] })
  await $.session.start(START)
  await say($, 'profile work')
  await callTool($, { profile: 'work' })
  await endTurn($)
  expect(seen.opened).toHaveLength(2)
  expect(seen.opened[1].argv.join(' ')).not.toContain('.claude-work')
  expect(seen.commands).toEqual(['exit'])
})

test('a session opened by a switch reports and hands back instead of opening another', async ($, on) => {
  const seen = createSession(on, { variables: { SPELLS_SWITCH_REPORT: REPORT } })
  await $.session.start(START)
  expect(seen.files.get(REPORT)).toBe('{}')
  await say($, 'profile default')
  await callTool($, { profile: 'default', slug: 'fix' })
  await endTurn($)
  expect(seen.opened).toHaveLength(0)
  expect(seen.files.get(REPORT)).toBe('{"next":{"profile":"default","slug":"fix"}}')
  expect(seen.commands).toEqual(['exit'])
})

test('the desktop app gets no tool', async ($, on) => {
  const seen = createSession(on)
  await $.session.start({ ...START, surface: 'desktop' })
  expect(seen.tools).toEqual([])
})
