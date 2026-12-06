import { expect, test } from 'claude-code/testing'

const DIR = '/lists'

const PANE = {
  plugin: 'spell-tasks',
  component: 'Pane',
  requestId: 'spell-tasks',
  surface: 'terminal',
  props: { title: 'Tasks', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

// An in-memory lists folder standing in for the engine's file system and processes
function disk(files: Record<string, string>, env: Record<string, string> = { SPELL_TASKS_DIR: DIR, HOME: '/fakehome' }) {
  const isFile = (path: string) => path in files
  const isDir = (path: string) => path === DIR || Object.keys(files).some(f => f.startsWith(`${path}/`))

  return {
    files,
    install(on: (name: string, hook: (...args: any[]) => unknown) => void) {
      on('env.get', (_: unknown, e: { name: string }) => ({ value: env[e.name] }))
      on('session.cwd', () => ({ value: '/work' }))
      on('fs.exists', (_: unknown, e: { path: string }) => ({ value: isFile(e.path) || isDir(e.path) }))
      on('fs.list', (_: unknown, e: { path: string }) => ({
        value: Object.keys(files)
          .filter(f => f.startsWith(`${e.path}/`) && !f.slice(e.path.length + 1).includes('/'))
          .map(f => ({ name: f.slice(e.path.length + 1), kind: 'file', mtimeMs: 1 })),
      }))
      on('fs.read', (_: unknown, e: { path: string }) => {
        if (!isFile(e.path)) throw new Error(`ENOENT ${e.path}`)
        return { value: files[e.path] }
      })
      on('fs.write', (_: unknown, e: { path: string; text: string }) => {
        files[e.path] = e.text
        return { value: undefined }
      })
      on('process.run', (_: unknown, e: { argv: string[] }) => {
        if (e.argv[0] === 'rm') delete files[e.argv[2] ?? '']
        return { value: { exitCode: e.argv[0] === 'git' || e.argv[0] === 'which' ? 1 : 0, stdout: '', stderr: '' } }
      })
      on('command.register', () => ({ value: { command: 'todo' } }))
      on('ui.open', () => ({ value: { isPlaced: true } }))
      on('ui.focus', () => ({ value: {} }))
      on('ui.toast', () => ({ value: undefined }))
      on('clock.every', () => ({ value: undefined }))
      on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
    },
  }
}

async function open($: any, on: any, files: Record<string, string>, env?: Record<string, string>) {
  const d = disk(files, env)
  d.install(on)
  await $.session.start({ cwd: '/work', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount(PANE)

  return { d, ui }
}

const fieldKey = async (ui: any) => (await ui.find({ type: 'Input' }))?.key as string

test('typing a task and Enter appends it', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n- [ ] one\n' })

  await ui.input({ key: await fieldKey(ui), text: '  two \n' })

  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [ ] one\n- [ ] two\n')
  await ui.unmount()
})

test('a task is edited in place', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n- [x] one\n' })

  await ui.press({ key: 'edit-1' })
  await ui.input({ key: await fieldKey(ui), text: 'uno' })

  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [x] uno\n')
  await ui.unmount()
})

test('a deleted task comes back with undo', async ($, on) => {
  const start = '# work\n- [ ] one\n  - [ ] sub\n- [ ] two\n'
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: start })

  await ui.press({ key: 'del-1' })
  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [ ] two\n')

  await ui.press({ key: 'undo' })
  expect(d.files[`${DIR}/work.md`]).toBe(start)
  expect(await ui.find({ key: 'undo' })).toBe(undefined)
  await ui.unmount()
})

test('undo writes nothing once the list changed elsewhere', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n- [ ] one\n- [ ] two\n' })

  await ui.press({ key: 'del-1' })
  d.files[`${DIR}/work.md`] = '# work\n- [ ] edited by an agent\n'
  await ui.press({ key: 'undo' })

  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [ ] edited by an agent\n')
  await ui.unmount()
})

test('clear done removes done tasks only', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n- [x] one\n- [ ] two\n' })

  await ui.press({ key: 'clear-done' })

  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [ ] two\n')
  await ui.unmount()
})

// A vault the pane can find: Obsidian installed and listed in its registry, with a .obsidian folder
const VAULT = {
  '/Applications/Obsidian.app': '',
  '/fakehome/Library/Application Support/obsidian/obsidian.json': '{"vaults":{"a1":{"path":"/vault","open":true}}}',
  '/vault/.obsidian/app.json': '{}',
}

test('a new list asks where, then is created, selected and refuses bad names', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n' })

  await ui.press({ key: 'new-list' })
  await ui.press({ key: 'place-local' })
  await ui.input({ key: await fieldKey(ui), text: 'bad name' })
  expect(Object.keys(d.files)).toEqual([`${DIR}/work.md`])

  await ui.input({ key: await fieldKey(ui), text: 'PROJ-1' })
  expect(d.files['/work/.tasks/PROJ-1.md']).toBe('# PROJ-1\n')
  expect((await ui.find({ key: 'tab-p:PROJ-1' }))?.text).toContain('PROJ-1')
  await ui.unmount()
})

test('a local list is refused when the session runs in the home folder', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n' }, { SPELL_TASKS_DIR: DIR, HOME: '/work' })

  await ui.press({ key: 'new-list' })
  await ui.press({ key: 'place-local' })
  expect(await ui.find({ type: 'Input' })).toBe(undefined)

  await ui.press({ key: 'place-global' })
  await ui.input({ key: await fieldKey(ui), text: 'PROJ-1' })
  expect(d.files[`${DIR}/PROJ-1.md`]).toBe('# PROJ-1\n')
  expect('/work/.tasks/PROJ-1.md' in d.files).toBe(false)
  await ui.unmount()
})

test('a global list is created on request, even in a project', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n' })

  await ui.press({ key: 'new-list' })
  await ui.press({ key: 'place-global' })
  await ui.input({ key: await fieldKey(ui), text: 'PROJ-2' })
  expect(d.files[`${DIR}/PROJ-2.md`]).toBe('# PROJ-2\n')
  expect('/work/.tasks/PROJ-2.md' in d.files).toBe(false)
  expect((await ui.find({ key: 'tab-g:PROJ-2' }))?.text).toContain('PROJ-2')
  await ui.unmount()
})

test('with an Obsidian vault, a new list asks if it is personal and "yes" files it in the vault', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n', ...VAULT })

  await ui.press({ key: 'new-list' })
  await ui.press({ key: 'personal-yes' })
  await ui.input({ key: await fieldKey(ui), text: 'casa' })

  const text = d.files['/vault/Tasks/casa.md'] ?? ''
  expect(text.startsWith('---\ntags: [reference]\ncreated: ')).toBe(true)
  expect(text.endsWith('---\n\n# casa\n')).toBe(true)
  expect((await ui.find({ key: 'tab-o:casa' }))?.text).toContain('casa')
  await ui.unmount()
})

test('answering no to personal leads to the local or global choice', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n', ...VAULT })

  await ui.press({ key: 'new-list' })
  await ui.press({ key: 'personal-no' })
  await ui.press({ key: 'place-global' })
  await ui.input({ key: await fieldKey(ui), text: 'g1' })

  expect(d.files[`${DIR}/g1.md`]).toBe('# g1\n')
  expect(Object.keys(d.files).some(f => f.startsWith('/vault/Tasks/'))).toBe(false)
  await ui.unmount()
})

test('without Obsidian the personal question is skipped', async ($, on) => {
  const { ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n' })

  await ui.press({ key: 'new-list' })

  expect(await ui.find({ key: 'personal-yes' })).toBe(undefined)
  expect(await ui.find({ key: 'place-local' })).not.toBe(undefined)
  await ui.unmount()
})

test('OBSIDIAN_VAULT and OBSIDIAN_TASKS_DIR choose the personal folder', async ($, on) => {
  const env = { SPELL_TASKS_DIR: DIR, HOME: '/fakehome', OBSIDIAN_VAULT: '/other', OBSIDIAN_TASKS_DIR: '10-notes/Tasks' }
  const { d, ui } = await open($, on, { '/Applications/Obsidian.app': '', '/other/.obsidian/app.json': '{}', '/other/10-notes/Tasks/a.md': '# a\n' }, env)

  await ui.input({ key: await fieldKey(ui), text: 'one\n' })
  expect(d.files['/other/10-notes/Tasks/a.md']).toBe('# a\n- [ ] one\n')
  await ui.unmount()
})

test('a vault folder that escapes the vault disables personal lists', async ($, on) => {
  const env = { SPELL_TASKS_DIR: DIR, HOME: '/fakehome', OBSIDIAN_VAULT: '/vault', OBSIDIAN_TASKS_DIR: '../x' }
  const { ui } = await open($, on, { ...VAULT }, env)

  await ui.press({ key: 'new-list' })
  expect(await ui.find({ key: 'personal-yes' })).toBe(undefined)
  await ui.unmount()
})

test('two vaults and none open: personal stays unavailable until OBSIDIAN_VAULT picks one', async ($, on) => {
  const registry = '{"vaults":{"a":{"path":"/v1"},"b":{"path":"/v2"}}}'
  const files = { '/Applications/Obsidian.app': '', '/fakehome/Library/Application Support/obsidian/obsidian.json': registry, '/v1/.obsidian/x': '', '/v2/.obsidian/x': '' }
  const { ui } = await open($, on, files)

  await ui.press({ key: 'new-list' })
  expect(await ui.find({ key: 'personal-yes' })).toBe(undefined)
  await ui.unmount()
})

test('a list moves between scopes, keeps its text, and never overwrites', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n- [ ] one\n', ...VAULT })
  await ui.press({ key: 'tab-g:work' })

  await ui.press({ key: 'move' })
  await ui.press({ key: 'move-personal' })
  expect(`${DIR}/work.md` in d.files).toBe(false)
  expect(d.files['/vault/Tasks/work.md']).toBe('---\ntags: [reference]\ncreated: ' + (d.files['/vault/Tasks/work.md'] ?? '').slice(31, 41) + '\n---\n\n# work\n- [ ] one\n')
  expect((await ui.find({ key: 'tab-o:work' }))?.text).toContain('work')

  await ui.press({ key: 'move' })
  expect(await ui.find({ key: 'move-personal' })).toBe(undefined)
  await ui.press({ key: 'move-local' })
  expect(d.files['/work/.tasks/work.md']).toContain('- [ ] one')
  expect('/vault/Tasks/work.md' in d.files).toBe(false)

  d.files[`${DIR}/work.md`] = '# other work\n'
  await ui.press({ key: 'move' })
  await ui.press({ key: 'move-global' })
  expect(d.files[`${DIR}/work.md`]).toBe('# other work\n')
  expect('/work/.tasks/work.md' in d.files).toBe(true)
  await ui.unmount()
})

test('deleting a list asks first, then undo brings it back', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n- [ ] one\n' })

  await ui.press({ key: 'delete-list' })
  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [ ] one\n')
  await ui.press({ key: 'keep' })
  expect(await ui.find({ key: 'confirm-delete' })).toBe(undefined)

  await ui.press({ key: 'delete-list' })
  await ui.press({ key: 'confirm-delete' })
  expect(`${DIR}/work.md` in d.files).toBe(false)

  await ui.press({ key: 'undo' })
  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [ ] one\n')
  await ui.unmount()
})

test('switching list drops an open edit and its text', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/a.md`]: '# a\n- [ ] foo\n', [`${DIR}/b.md`]: '# b\n' })
  await ui.press({ key: 'tab-g:a' })
  await ui.press({ key: 'edit-1' })
  const editing = await fieldKey(ui)

  await ui.press({ key: 'tab-g:b' })

  expect(await fieldKey(ui)).not.toBe(editing)
  expect((await ui.find({ type: 'Input' }))?.text ?? '').not.toContain('foo')
  expect(d.files[`${DIR}/b.md`]).toBe('# b\n')
  await ui.unmount()
})

test('an emptied edit leaves the task as it was', async ($, on) => {
  const { d, ui } = await open($, on, { [`${DIR}/work.md`]: '# work\n- [ ] keep\n' })

  await ui.press({ key: 'edit-1' })
  await ui.input({ key: await fieldKey(ui), text: '   ' })

  expect(d.files[`${DIR}/work.md`]).toBe('# work\n- [ ] keep\n')
  await ui.unmount()
})

test('without a folder option or SPELL_TASKS_DIR, global lists live in $AI_HOME/state/tasks', async ($, on) => {
  const { d, ui } = await open($, on, { '/ai/state/tasks/work.md': '# work\n' }, { HOME: '/fakehome', AI_HOME: '/ai' })

  await ui.input({ key: await fieldKey(ui), text: 'one\n' })

  expect(d.files['/ai/state/tasks/work.md']).toBe('# work\n- [ ] one\n')
  await ui.unmount()
})

test('the legacy DEV_TASKS_DIR still sets the lists folder', async ($, on) => {
  const { d, ui } = await open($, on, { '/old/work.md': '# work\n' }, { HOME: '/fakehome', DEV_TASKS_DIR: '/old' })

  await ui.input({ key: await fieldKey(ui), text: 'one\n' })

  expect(d.files['/old/work.md']).toBe('# work\n- [ ] one\n')
  await ui.unmount()
})

test('SPELL_TASKS_DIR wins over DEV_TASKS_DIR', async ($, on) => {
  const { d, ui } = await open($, on, { '/new/work.md': '# work\n' }, { HOME: '/fakehome', SPELL_TASKS_DIR: '/new', DEV_TASKS_DIR: '/old' })

  await ui.input({ key: await fieldKey(ui), text: 'one\n' })

  expect(d.files['/new/work.md']).toBe('# work\n- [ ] one\n')
  await ui.unmount()
})

test('without AI_HOME either, global lists live in ~/.spellbook/state/tasks', async ($, on) => {
  const { d, ui } = await open($, on, { '/u/.spellbook/state/tasks/work.md': '# work\n' }, { HOME: '/u' })

  await ui.input({ key: await fieldKey(ui), text: 'one\n' })

  expect(d.files['/u/.spellbook/state/tasks/work.md']).toBe('# work\n- [ ] one\n')
  await ui.unmount()
})
