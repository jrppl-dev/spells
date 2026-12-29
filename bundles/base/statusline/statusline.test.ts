import { expect, mock, test } from 'claude-code/testing'

import { layout, visible } from './layout.js'
import { modelName } from './register.js'
import { themes } from './themes.js'
import { hex, runs, tree } from './tree.js'

const plain = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, '')
const DATA = {
  email: 'me@example.com', model: 'Opus 5.6', tokens: 42000, warnAt: 200000, handoffAt: 300000,
  path: '~/work/shop', branch: 'main', fiveHour: { used: 30, resetsAt: '09:40' }, week: { used: 12, resetsAt: 'Thu' }, used: { SKILL: ['recap'], AGENT: [], MCP: ['figma'] },
}
const SITE = {
  plugin: 'spells-base', component: 'StatusLine', requestId: 'status', surface: 'terminal',
  viewport: { columns: 120, rows: 40 },
  props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 120 },
} as const

const ACCOUNT = JSON.stringify({ oauthAccount: { emailAddress: 'me@example.com' } })

function stubs(on: any, saved: Map<string, unknown>, { root = () => '/Users/me/shop', account = (): string | Promise<string> => ACCOUNT } = {}) {
  const clock = mock.clock(on)
  // Not /home: macOS mounts it, and Claude Code looks up no branch there
  mock.env(on, { HOME: '/Users/me' })
  on('session.start', () => ({ cwd: '/work' }))
  on('session.measure', ($: any, e: any) => ({ changed: e.changed }))
  on('command.register', () => ({ value: undefined }))
  on('tool.register', () => ({ value: undefined }))
  on('store.get', ($: any, e: any) => ({ value: saved.get(e.key) }))
  on('store.set', ($: any, e: any) => { saved.set(e.key, e.value); return { value: undefined } })
  on('fs.read', async () => ({ value: await account() }))
  on('session.model', () => ({ value: 'Opus 5.6' }))
  on('session.root', () => ({ value: root() }))
  on('vcs.detect', ($: any, e: any) => ({
    vcs: 'git', root: e.path, mainRoot: null, revision: null, branch: 'main', defaultBranch: null, remote: null,
  }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, tokens: 42000 }, rateLimits: [{ kind: 'seven_day', percentUsed: 12 }] },
  }))
  on('session.messages', () => ({
    value: [{ role: 'assistant', text: '', uuid: 'm1', toolUses: [
      { tool_use_id: 't1', tool: 'Skill', input: { skill: 'recap' } },
      { tool_use_id: 't2', tool: 'mcp__figma__whoami', input: {} },
    ] }],
  }))
  // Stands for Claude Code drawing the text it is handed. A drawn tree may not hold color codes, so they are removed
  on('ui.render', ($: any, e: any) => ({ type: 'Text', props: {}, children: [plain(e.props.text ?? 'nothing')] }))
  return clock
}
const START = { surface: 'terminal', isInteractive: true, cwd: '/work' } as const

test('each theme shows the same figures in its own words', () => {
  const matrix = plain(layout(themes.matrix, DATA))
  for (const part of ['OPERATOR', 'me@example.com', 'CONSTRUCT', 'Opus 5.6', '42k/300k', 'PATH ~/work/shop (main)', '70% reset 09:40', '88% reset Thu', 'SKILL recap ┃ MCP figma']) {
    expect(matrix).toContain(part)
  }
  const fallout = plain(layout(themes.fallout, DATA))
  for (const part of ['> DWELLER', '> TERMINAL', 'RADS', 'VAULT ~/work/shop (main)', '70% refill 09:40', '88% refill Thu', '> PERKS']) expect(fallout).toContain(part)
})

test('the default theme fits the figures in two rows, and in more on a narrow terminal', () => {
  const wide = plain(layout(themes.default, DATA, { columns: 180 }))
  expect(wide).toBe('📂 ~/work/shop (main) · 👤 me@example.com · 🤖 Opus 5.6 · 🧠 ▓░░░░░░░░░ 42k/300k · ⏳ 5h 70% left (resets 09:40) · 📅 week 88% left (resets Thu)\n📚 recap · 🔌 figma')
  const narrow = layout(themes.default, DATA, { columns: 60 }).split('\n')
  expect(narrow).toHaveLength(4)
  for (const row of narrow) expect(visible(row) <= 56).toBe(true)
})

test('the default theme warns near the limit and keeps the handoff command on a short terminal', () => {
  expect(plain(layout(themes.default, { ...DATA, tokens: 220000 }))).toContain('220k/300k ⚠ plan handoff')
  const short = plain(layout(themes.default, { ...DATA, tokens: 320000 }, { columns: 160, maxRows: 2 })).split('\n')
  expect(short).toHaveLength(2)
  expect(short[0]).toContain('▓▓▓▓▓▓▓▓▓▓ 320k/300k 🔴 handoff now')
  expect(short[1]).toBe('📋 copy: /spells-base:handoff')
  expect(plain(layout(themes.default, { ...DATA, used: { SKILL: [], AGENT: [], MCP: [] } }))).toContain('🧰 none used')
})

test('a long path keeps its last folders and stays in its row', () => {
  const path = '~/projects/a-very-long-company-name/another-long-folder/shop'
  for (const theme of Object.values(themes)) {
    const rows = layout(theme, { ...DATA, path }, { columns: 60 }).split('\n')
    expect(plain(rows[0])).toContain('…/')
    expect(plain(rows[0])).toContain('shop (main)')
    expect(visible(rows[0]) <= 56).toBe(true)
    const branch = 'feature/a-branch-name-that-is-far-too-long-for-this-row'
    expect(visible(layout(theme, { ...DATA, branch }, { columns: 80 }).split('\n')[0]) <= 76).toBe(true)
  }
  expect(plain(layout(themes.default, { ...DATA, path: '/tmp', branch: undefined }))).toContain('📂 /tmp ·')
})

test('rows fill the terminal without passing its edge', () => {
  for (const theme of [themes.matrix, themes.fallout]) {
    for (const row of layout(theme, DATA, { columns: 120 }).split('\n')) expect(visible(row)).toBe(116)
  }
})

test('the handoff command shows near the limit and survives a short terminal', () => {
  expect(plain(layout(themes.matrix, DATA))).not.toContain('handoff')
  expect(plain(layout(themes.matrix, { ...DATA, tokens: 220000 }))).toContain('! PLAN HANDOFF')
  const short = plain(layout(themes.matrix, { ...DATA, tokens: 320000 }, { maxRows: 2 }))
  expect(short.split('\n')).toHaveLength(2)
  expect(short).toContain('/spells-base:handoff')
})

test('model ids read as names', () => {
  expect(modelName('claude-opus-5-6')).toBe('Opus 5.6')
  expect(modelName('claude-opus-5-6[1m]')).toBe('Opus 5.6[1m]')
  expect(modelName('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  expect(modelName('claude-sonnet-5')).toBe('Sonnet 5')
  expect(modelName('my-gateway-model')).toBe('my-gateway-model')
})

test('missing figures and control characters are left out', () => {
  const text = layout(themes.matrix, { ...DATA, email: 'a\u001b]0;x\u0007b', tokens: undefined, fiveHour: undefined, week: undefined })
  expect(plain(text)).toContain('a]0;xb')
  expect(plain(text)).not.toContain('UPLINK')
  expect(plain(text)).not.toContain('NaN')
})

test('the status line draws, and a theme change shows and is saved', async ($, on) => {
  const saved = new Map<string, unknown>()
  stubs(on, saved)
  await $.session.start(START)
  const ui = await $.ui.mount(SITE)
  expect(await ui.find({ type: 'Text', text: /👤 me@example.com/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /📚 recap · 🔌 figma/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /42k\/300k/ })).toBeDefined()

  const answer = await $.command.run({ command: 'statusline-theme', args: 'Fallout' })
  expect(answer.text).toBe('Status line theme: fallout')
  expect(saved.get('statusline-theme')).toBe('fallout')
  expect(await ui.find({ type: 'Text', text: /DWELLER/ })).toBeDefined()
})

test('the folder and branch show, and follow the session when it moves', async ($, on) => {
  let root = '/Users/me/shop'
  const clock = stubs(on, new Map(), { root: () => root })
  await $.session.start(START)
  const ui = await $.ui.mount(SITE)
  expect(await ui.find({ type: 'Text', text: /📂 ~\/shop \(main\)/ })).toBeDefined()
  root = '/srv/other'
  await clock.advance(2000)
  expect(await ui.find({ type: 'Text', text: /📂 \/srv\/other/ })).toBeDefined()
})

test('an account that could not be read at the start shows later', async ($, on) => {
  // Half a file: Claude Code was still writing it
  let account = '{"oauthAcc'
  const clock = stubs(on, new Map(), { account: () => account })
  await $.session.start(START)
  const ui = await $.ui.mount(SITE)
  expect(await ui.find({ type: 'Text', text: /me@example.com/ })).toBeUndefined()
  account = ACCOUNT
  await clock.advance(2000)
  expect(await ui.find({ type: 'Text', text: /👤 me@example.com/ })).toBeDefined()
})

test('a usage update during the start does not lose the account', async ($, on) => {
  const usage = { startedAt: 0, context: { window: 200000, tokens: 42000 }, rateLimits: [], changed: ['context'] } as any
  stubs(on, new Map(), { account: async () => { await $.session.measure(usage); return ACCOUNT } })
  await $.session.start(START)
  const ui = await $.ui.mount(SITE)
  expect(await ui.find({ type: 'Text', text: /👤 me@example.com/ })).toBeDefined()
})

test('a theme chosen in another session shows here without a turn', async ($, on) => {
  const saved = new Map<string, unknown>()
  const clock = stubs(on, saved)
  await $.session.start(START)
  const ui = await $.ui.mount(SITE)
  expect(await ui.find({ type: 'Text', text: /👤 me@example.com/ })).toBeDefined()
  saved.set('statusline-theme', 'fallout')
  await clock.advance(2000)
  expect(await ui.find({ type: 'Text', text: /DWELLER/ })).toBeDefined()
})

test('the command lists themes and refuses an unknown one', async ($, on) => {
  const saved = new Map<string, unknown>([['statusline-theme', 'fallout']])
  stubs(on, saved)
  await $.session.start(START)
  expect((await $.command.run({ command: 'statusline-theme', args: '' })).text).toContain('default, matrix, fallout (active)')
  expect((await $.command.run({ command: 'statusline-theme', args: 'neon' })).text).toContain('Available: default, matrix, fallout')
  expect(saved.get('statusline-theme')).toBe('fallout')
})

test("a status line from the person's settings is left alone", async ($, on) => {
  stubs(on, new Map())
  await $.session.start(START)
  const ui = await $.ui.mount({ ...SITE, props: { ...SITE.props, text: 'mine' } })
  expect(await ui.find({ type: 'Text', text: 'mine' })).toBeDefined()
})

const BAND = {
  plugin: 'spells-base', component: 'AbovePrompt', requestId: 'band', viewport: { columns: 120, rows: 40 },
  props: {
    hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 }, view: {},
  },
} as const

test('color codes become colored runs', () => {
  expect(hex(46)).toBe('#00ff00')
  expect(hex(214)).toBe('#ffaf00')
  expect(hex(232)).toBe('#080808')
  expect(hex(255)).toBe('#eeeeee')
  expect(() => hex(7)).toThrow('use 16 to 255')
  expect(runs('\u001b[1;38;5;157mOpus\u001b[0m plain')).toEqual([
    { color: '#afffaf', weight: 'bold', text: 'Opus' }, { text: ' plain' },
  ])
})

test('the desktop app keeps its own background and text color', () => {
  const props = (given: object) => given
  expect(tree({ Box: props, Text: props }, 'plain \u001b[38;5;46mgreen\u001b[0m')).toEqual({
    flexDirection: 'column', paddingX: 1,
    children: [{ mono: true, wrap: 'clip', children: [{ children: ['plain '] }, { color: '#00ff00', children: ['green'] }] }],
  })
})

test('the desktop app draws the rows above the prompt, in the chosen theme', async ($, on) => {
  stubs(on, new Map())
  await $.session.start({ ...START, surface: 'desktop' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /👤 me@example.com/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /📚 recap · 🔌 figma/ })).toBeDefined()
  await $.command.run({ command: 'statusline-theme', args: 'fallout' })
  expect(await ui.find({ type: 'Text', text: /DWELLER/ })).toBeDefined()
})

test('the terminal draws nothing above the prompt', async ($, on) => {
  stubs(on, new Map())
  await $.session.start(START)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /👤/ })).toBeUndefined()
})
