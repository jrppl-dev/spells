import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, Register } from 'claude-code'

import type { Mode, Row, TaskScope } from '../types'
import {
  addTask, canUndo, cleanItem, clearDone, defaultListsFolder, editTask, firstPinned, isListName, keyFor, parse, pick, pickVault, registryVaults, removeTask, SCOPE_LABEL, scopeOfKey,
  toggle, vaultSubfolder, withFrontmatter, withoutFrontmatter,
} from './tasks'

// One markdown file per list (`- [ ]` / `- [x]` items), shared with the bundled `tasks` CLI and any agent that edits files.
// Three scopes shown as tabs: local lists (<session folder>/.tasks), global lists (SPELL_TASKS_DIR) and personal lists (a folder in the Obsidian vault, when one is found)
const PANE = 'spell-tasks'
const POLL_MS = 2000
const ARCHIVE = '.archive'

const lists = atom({ plugin: 'spell-tasks', key: 'lists' } as const, [])
const current = atom({ plugin: 'spell-tasks', key: 'current' } as const, null)
const rows = atom({ plugin: 'spell-tasks', key: 'rows' } as const, [])
const error = atom({ plugin: 'spell-tasks', key: 'error' } as const, null)
const mode = atom({ plugin: 'spell-tasks', key: 'mode' } as const, { kind: 'add' } as Mode)
// The list key a delete waits on a second press for
const confirming = atom({ plugin: 'spell-tasks', key: 'confirming' } as const, null)
const hideDone = atom({ plugin: 'spell-tasks', key: 'hideDone' } as const, false)
const undo = atom({ plugin: 'spell-tasks', key: 'undo' } as const, null)
// Part of the text field's key: a new key draws the field afresh, empty or holding the text being edited
const inputId = atom({ plugin: 'spell-tasks', key: 'inputId' } as const, 0)
// The personal lists folder, or null while no Obsidian vault is found
const personal = atom({ plugin: 'spell-tasks', key: 'personal' } as const, null)

// Module variables reset on reload; they only avoid redundant redraws
let lastSignature = ''

// Set by register from the `folder` option; empty falls back to $SPELL_TASKS_DIR (legacy $DEV_TASKS_DIR), then <$AI_HOME or ~/.spellbook>/state/tasks (the CLI's order too)
let configured = ''

async function dir($: Engine): Promise<string> {
  const home = (await $.env.get('HOME')) ?? ''
  const raw = configured || (await $.env.get('SPELL_TASKS_DIR')) || (await $.env.get('DEV_TASKS_DIR')) || defaultListsFolder(await $.env.get('AI_HOME'))

  return raw.replace(/^~(?=$|\/)/, home).replace(/\/+$/, '')
}

// A project's own lists live in <session folder>/.tasks; the folder is the one the session runs in
async function projectDir($: Engine): Promise<string> {
  try {
    const cwd = (await $.session.cwd()).replace(/\/+$/, '')
    return cwd === '' ? '' : `${cwd}/.tasks`
  } catch {
    return ''
  }
}

// A local list needs a session folder other than home, where a .tasks would gather every project's lists
async function canUseLocal($: Engine): Promise<boolean> {
  const project = await projectDir($)
  const home = ((await $.env.get('HOME')) ?? '').replace(/\/+$/, '')

  return project !== '' && project !== `${home}/.tasks`
}

async function hasObsidianApp($: Engine, home: string): Promise<boolean> {
  const local = (await $.env.get('LOCALAPPDATA')) ?? ''
  const apps = ['/Applications/Obsidian.app', `${home}/Applications/Obsidian.app`, ...(local === '' ? [] : [`${local}/Programs/Obsidian/Obsidian.exe`])]
  for (const app of apps) if (await $.fs.exists(app)) return true
  try {
    return (await $.process.run(['which', 'obsidian'])).exitCode === 0
  } catch {
    return false
  }
}

// The vault: $OBSIDIAN_VAULT when it holds a .obsidian folder, else the single open (or single) vault in Obsidian's registry
async function findVault($: Engine, home: string): Promise<string | null> {
  const chosen = ((await $.env.get('OBSIDIAN_VAULT')) ?? '').trim().replace(/^~(?=$|\/)/, home).replace(/\/+$/, '')
  if (chosen !== '') return (await $.fs.exists(`${chosen}/.obsidian`)) ? chosen : null
  const xdg = (await $.env.get('XDG_CONFIG_HOME')) || `${home}/.config`
  const appData = (await $.env.get('APPDATA')) ?? ''
  const registries = [`${home}/Library/Application Support/obsidian/obsidian.json`, `${xdg}/obsidian/obsidian.json`, ...(appData === '' ? [] : [`${appData}/obsidian/obsidian.json`])]
  for (const file of registries) {
    if (!(await $.fs.exists(file))) continue
    const valid = []
    for (const v of registryVaults(await $.fs.read(file))) if (await $.fs.exists(`${v.path}/.obsidian`)) valid.push(v)

    return pickVault(valid)
  }

  return null
}

// The personal lists folder: the app must be installed, the vault unambiguous, and $OBSIDIAN_TASKS_DIR (relative to the vault, default Tasks) inside it
async function detectPersonal($: Engine): Promise<string | null> {
  try {
    const home = ((await $.env.get('HOME')) ?? '').replace(/\/+$/, '')
    if (!(await hasObsidianApp($, home))) return null
    const vault = await findVault($, home)
    const sub = vaultSubfolder(await $.env.get('OBSIDIAN_TASKS_DIR'))

    return vault === null || sub === null ? null : `${vault}/${sub}`
  } catch {
    return null
  }
}

async function refreshPersonal($: Engine) {
  const found = await detectPersonal($)
  await update($, personal, () => found)
}

// List keys are `p:<name>` (local), `g:<name>` (global) or `o:<name>` (personal), so equal names in different places stay distinct
async function folderOf($: Engine, key: string): Promise<string> {
  const scope = scopeOfKey(key)
  if (scope === 'local') return await projectDir($)
  if (scope === 'personal') return (await read($, personal)) ?? ''

  return await dir($)
}

const nameOf = (key: string) => key.slice(2)

async function pathOf($: Engine, key: string): Promise<string> {
  return `${await folderOf($, key)}/${nameOf(key)}.md`
}
const MARK: Record<TaskScope, string> = { local: '● ', global: '○ ', personal: '◆ ' }

type Task = Extract<Row, { kind: 'task' }>

const showError = ($: Engine, err: unknown) => update($, error, () => (err as Error).message)

async function scan($: Engine, folder: string, scope: TaskScope) {
  if (folder === '' || !(await $.fs.exists(folder))) return []
  const entries = await $.fs.list(folder)

  return entries
    .filter(f => f.kind === 'file' && f.name.endsWith('.md'))
    .map(f => ({ name: f.name.slice(0, -3), key: keyFor(scope, f.name.slice(0, -3)), mtimeMs: f.mtimeMs }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

async function branch($: Engine): Promise<string> {
  try {
    const r = await $.process.run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'])
    return r.exitCode === 0 ? r.stdout.trim() : ''
  } catch {
    return '' // not a git repo: fall back to the newest list
  }
}

async function load($: Engine, isForced = false) {
  try {
    const projectFiles = await scan($, await projectDir($), 'local')
    const globalFiles = await scan($, await dir($), 'global')
    const personalFiles = await scan($, (await read($, personal)) ?? '', 'personal')
    const files = [...projectFiles, ...globalFiles, ...personalFiles]
    let chosen = await read($, current)
    if (chosen === null || !files.some(f => f.key === chosen)) {
      // In a project with its own lists, open one of those; otherwise a global one, else a personal one
      const pool = projectFiles.length > 0 ? projectFiles : globalFiles.length > 0 ? globalFiles : personalFiles
      const name = pick(pool.map(f => ({ name: f.name, mtimeMs: f.mtimeMs })), await branch($))
      chosen = pool.find(f => f.name === name)?.key ?? null
    }
    const stamp = files.find(f => f.key === chosen)?.mtimeMs ?? 0
    const signature = `${files.map(f => f.key).join('|')}#${chosen}@${stamp}`
    if (!isForced && signature === lastSignature) return
    lastSignature = signature

    await update($, lists, () => files.map(f => f.key))
    await update($, current, () => chosen)
    await update($, rows, () => [])
    if (chosen !== null) {
      const parsed = parse(await $.fs.read(await pathOf($, chosen)))
      await update($, rows, () => parsed)
    }
    await update($, error, () => null)
  } catch (err) {
    await showError($, err)
  }
}

// Applies a pure text transform to the current list; undefined from the transform means the file moved under the pane.
// With an undo label the text before the write is kept for one undo
async function rewrite($: Engine, transform: (text: string) => string | undefined, undoLabel?: string): Promise<boolean> {
  const key = await read($, current)
  if (key === null) return false
  try {
    const path = await pathOf($, key)
    const before = await $.fs.read(path)
    const next = transform(before)
    if (next === undefined) {
      $.ui.toast('The list changed on disk; reloaded it.')
    } else if (next !== before) {
      await $.fs.write(path, next)
      if (undoLabel !== undefined) await update($, undo, () => ({ path, key, before, after: next, label: undoLabel }))
    }
  } catch (err) {
    await showError($, err)
    return false
  }
  await load($, true)

  return true
}

const flip = ($: Engine, row: Task) => rewrite($, text => toggle(text, row.line, row.text))

async function select($: Engine, key: string) {
  await update($, current, () => key)
  await update($, confirming, () => null)
  await clearField($)
  await load($, true)
}

async function runOrThrow($: Engine, argv: string[], failure: string) {
  const result = await $.process.run(argv)
  if (result.exitCode !== 0) throw new Error(result.stderr.trim() || failure)
}

// Moves the list to <folder>/.archive/ instead of deleting it; `tasks restore <list>` brings it back
async function archive($: Engine) {
  const key = await read($, current)
  if (key === null) return
  try {
    const folder = await folderOf($, key)
    const target = `${folder}/${ARCHIVE}`
    await runOrThrow($, ['mkdir', '-p', target], 'could not create the archive folder')
    const taken = await $.fs.exists(`${target}/${nameOf(key)}.md`)
    const dest = `${target}/${nameOf(key)}${taken ? `-${Date.now()}` : ''}.md`
    await runOrThrow($, ['mv', await pathOf($, key), dest], 'could not move the list')
    $.ui.toast(`Archived ${nameOf(key)}. Restore: tasks restore ${nameOf(key)}`)
  } catch (err) {
    await showError($, err)
    return
  }
  await update($, current, () => null)
  await load($, true)
}

const deleteTask = ($: Engine, row: Task) => rewrite($, text => removeTask(text, row.line, row.text), `Deleted "${row.text}"`)

async function clearDoneTasks($: Engine) {
  let removed = 0
  const isDone = await rewrite(
    $,
    text => {
      const result = clearDone(text)
      removed = result.removed
      return result.text
    },
    'Cleared done tasks',
  )
  if (isDone && removed === 0) $.ui.toast('No done tasks to clear.')
}

// Draws the text field afresh in the given mode: typed text from the mode before does not carry over
async function clearField($: Engine, next: Mode = { kind: 'add' }): Promise<number> {
  await update($, mode, () => next)
  const id = (await read($, inputId)) + 1
  await update($, inputId, () => id)

  return id
}

async function resetField($: Engine, next: Mode = { kind: 'add' }) {
  const id = await clearField($, next)
  try {
    await $.ui.focus({ requestId: PANE, key: `field-${id}` })
  } catch {
    // pane closed or not drawn: nothing to focus
  }
}

// The folder a scope stores lists in, or why the scope cannot be used right now
async function scopeFolder($: Engine, scope: TaskScope): Promise<{ folder: string } | { why: string }> {
  if (scope === 'global') return { folder: await dir($) }
  if (scope === 'personal') {
    const folder = await read($, personal)

    return folder === null ? { why: 'No Obsidian vault found. Set OBSIDIAN_VAULT to a vault folder (one holding .obsidian).' } : { folder }
  }

  return (await canUseLocal($)) ? { folder: await projectDir($) } : { why: 'This session runs in the home folder, so there is no project folder; pick global or personal.' }
}

const today = () => new Date().toISOString().slice(0, 10)

async function createList($: Engine, raw: string, scope: TaskScope) {
  const name = raw.trim()
  if (!isListName(name)) {
    $.ui.toast("List names use letters, digits, '.', '-' and '_'.")
    return
  }
  try {
    const where = await scopeFolder($, scope)
    if ('why' in where) {
      $.ui.toast(where.why)
      return
    }
    const key = keyFor(scope, name)
    for (const other of ['local', 'global', 'personal'] as const) {
      const there = other === scope ? where : await scopeFolder($, other)
      if (!('why' in there) && (await $.fs.exists(`${there.folder}/${name}.md`))) {
        $.ui.toast(`A ${SCOPE_LABEL[other]} list named ${name} already exists.`)
        return
      }
    }
    await runOrThrow($, ['mkdir', '-p', where.folder], 'could not create the lists folder')
    const text = `# ${name}\n`
    await $.fs.write(`${where.folder}/${name}.md`, scope === 'personal' ? withFrontmatter(text, today()) : text)
    await select($, key)
  } catch (err) {
    await showError($, err)
    return
  }
  await resetField($)
}

// Copies the current list to another scope, checks the copy, then removes the original; never overwrites a list of the same name
async function moveList($: Engine, target: TaskScope) {
  const key = await read($, current)
  await clearField($)
  if (key === null || scopeOfKey(key) === target) return
  const name = nameOf(key)
  try {
    const where = await scopeFolder($, target)
    if ('why' in where) {
      $.ui.toast(where.why)
      return
    }
    const dest = `${where.folder}/${name}.md`
    if (await $.fs.exists(dest)) {
      $.ui.toast(`A ${SCOPE_LABEL[target]} list named ${name} already exists; nothing moved.`)
      return
    }
    const source = await pathOf($, key)
    const text = await $.fs.read(source)
    const copy = target === 'personal' ? withFrontmatter(text, today()) : withoutFrontmatter(text)
    await runOrThrow($, ['mkdir', '-p', where.folder], 'could not create the lists folder')
    await $.fs.write(dest, copy)
    if ((await $.fs.read(dest)) !== copy) throw new Error(`The copy at ${dest} did not match; the original stays at ${source}.`)
    await runOrThrow($, ['rm', '--', source], `copied to ${dest}, but could not remove ${source}`)
    $.ui.toast(`Moved ${name} to ${SCOPE_LABEL[target]}.`)
    await select($, keyFor(target, name))
  } catch (err) {
    await showError($, err)
  }
}

async function submit($: Engine, value: string) {
  const state = await read($, mode)
  if (state.kind === 'new-list') return createList($, value, state.scope)
  if (state.kind !== 'add' && state.kind !== 'edit') return
  const item = cleanItem(value)
  if (item === '') {
    if (state.kind === 'edit') $.ui.toast('A task needs text; use ✕ to delete it.')
    return
  }
  if (state.kind === 'edit') {
    await rewrite($, text => editTask(text, state.line, state.text, item))
  } else {
    await rewrite($, text => addTask(text, item))
  }
  await resetField($)
}

// Removes the file for good; the text stays in the undo slot for this session
async function deleteList($: Engine) {
  const key = await read($, confirming)
  await update($, confirming, () => null)
  if (key === null) return
  try {
    const path = await pathOf($, key)
    const before = await $.fs.read(path)
    await runOrThrow($, ['rm', '--', path], 'could not delete the list')
    await update($, undo, () => ({ path, key, before, after: null, label: `Deleted list ${nameOf(key)}` }))
  } catch (err) {
    await showError($, err)
    return
  }
  await update($, current, () => null)
  await load($, true)
}

async function undoLast($: Engine) {
  const last = await read($, undo)
  if (last === null) return
  try {
    const now = (await $.fs.exists(last.path)) ? await $.fs.read(last.path) : null
    if (!canUndo(now, last.after)) {
      $.ui.toast('The list changed since; nothing restored.')
      await update($, undo, () => null)
      return
    }
    await runOrThrow($, ['mkdir', '-p', last.path.slice(0, last.path.lastIndexOf('/'))], 'could not recreate the lists folder')
    await $.fs.write(last.path, last.before)
    await update($, undo, () => null)
    await update($, current, () => last.key)
  } catch (err) {
    await showError($, err)
    return
  }
  await load($, true)
}

const show = ($: Engine) => $.ui.open({ id: PANE, title: 'Tasks', focus: true })

// A pinned list opens the pane at session start, without the keyboard; any failure leaves the pane closed
async function openPinned($: Engine) {
  try {
    const keys = [
      ...(await scan($, await projectDir($), 'local')),
      ...(await scan($, await dir($), 'global')),
      ...(await scan($, (await read($, personal)) ?? '', 'personal')),
    ].map(f => f.key)
    const entries: { key: string; text: string }[] = []
    for (const key of keys) {
      try {
        entries.push({ key, text: await $.fs.read(await pathOf($, key)) })
      } catch {
        // unreadable: not a pin; load() reports read errors for the list on show
      }
    }
    const pinned = firstPinned(entries)
    if (pinned === null) return
    await select($, pinned)
    await $.ui.open({ id: PANE, title: 'Tasks' })
  } catch (err) {
    await showError($, err)
  }
}

export const register: Register = (on, options) => {
  configured = typeof options.folder === 'string' ? options.folder.trim() : ''

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'todo', description: 'Open the task list pane (local, global and personal lists)' })
    lastSignature = ''
    await refreshPersonal($)
    await load($, true)
    // The pane starts closed unless a list is pinned; otherwise it opens on /todo
    await openPinned($)
    $.clock.every(POLL_MS, () => void load($))

    return next(e)
  })

  on('command.run', { command: 'todo' }, async $ => {
    await refreshPersonal($)
    await load($, true)
    await show($)

    const vault = await read($, personal)

    return {
      text: `Tasks pane opened. Local lists: ${await projectDir($)}/<name>.md. Global lists: ${await dir($)}/<name>.md. Personal lists: ${vault === null ? 'unavailable (no Obsidian vault found)' : `${vault}/<name>.md`}.`,
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input, Progress } = $.ui.resolve(e)
    const keys = await read($, lists)
    const key = await read($, current)
    const list = await read($, rows)
    const problem = await read($, error)
    const field = await read($, mode)
    const pending = await read($, confirming)
    const isHidingDone = await read($, hideDone)
    const last = await read($, undo)
    const fieldKey = `field-${await read($, inputId)}`
    const tasks = list.filter((r): r is Task => r.kind === 'task')
    const done = tasks.filter(t => t.isDone).length
    // Same numbering as `tasks show` / `tasks done <list> <n>`: 1-based position among all tasks
    const numberOf = new Map(tasks.map((t, i) => [t.line, i + 1]))
    const width = String(tasks.length).length
    const shown = isHidingDone ? list.filter(r => r.kind !== 'task' || !r.isDone) : list
    const startEdit = (r: Task) => resetField($, { kind: 'edit', line: r.line, text: r.text, number: numberOf.get(r.line) ?? 0 })
    const vault = await read($, personal)
    const label = field.kind === 'edit' ? `Edit #${field.number} ` : field.kind === 'new-list' ? `New ${SCOPE_LABEL[field.scope]} list ` : '+ '
    const isTyping = field.kind === 'add' || field.kind === 'edit' || field.kind === 'new-list'
    const here = key === null ? null : scopeOfKey(key)
    const leave = () => resetField($)
    const chooser = (question: string, options: { key: string; hotkey: string; label: string; onPress: () => unknown }[]) => (
      <Box columnGap={2} flexWrap="wrap">
        <Text bold>{question}</Text>
        {options.map(o => (
          <Button key={o.key} plain hotkey={o.hotkey} onPress={() => void o.onPress()}>{o.label}</Button>
        ))}
        <Button key="cancel" plain dimColor onPress={() => void leave()}>cancel</Button>
      </Box>
    )
    const ask = (next: Mode) => resetField($, next)
    const place = (scope: TaskScope) => scopeFolder($, scope).then(w => ('why' in w ? $.ui.toast(w.why) : resetField($, { kind: 'new-list', scope })))

    return (
      <Box flexDirection="column">
        {(['local', 'global', 'personal'] as const).map(scope => {
          const group = keys.filter(k => scopeOfKey(k) === scope)
          if (group.length === 0) return null

          return (
            // One row per scope; hotkey: one digit or lowercase letter only, so the first nine tabs overall get 1-9
            <Box key={`scope-${scope}`} columnGap={2} flexWrap="wrap">
              <Box width={9}><Text color="cyan">{MARK[scope]}{SCOPE_LABEL[scope]}</Text></Box>
              {group.map(k => {
                const i = keys.indexOf(k)

                return (
                  <Button key={`tab-${k}`} plain hotkey={i < 9 ? String(i + 1) : undefined} onPress={() => select($, k)}>
                    <Text inverse={k === key} bold={k === key} dimColor={k !== key}>{nameOf(k)}</Text>
                  </Button>
                )
              })}
            </Box>
          )
        })}
        {vault === null && <Text dimColor>◆ personal: no Obsidian vault found</Text>}
        <Box columnGap={2} marginTop={1}>
          {key !== null && here !== null && <Text bold>{MARK[here]}{nameOf(key)}</Text>}
          {key !== null && <Text dimColor>{done}/{tasks.length} done</Text>}
          {/* In-body close: the engine's close mark sits on the frame's top row, which hosts like Orca overlay with their own tab close */}
          <Button key="close" plain dimColor hotkey="q" onPress={() => $.ui.close({ id: PANE })}>close</Button>
        </Box>
        {tasks.length > 0 && <Progress label="Done" value={done} max={tasks.length} valueText={`${done} of ${tasks.length} done`} color="green" />}
        {pending !== null ? (
          <Box columnGap={2}>
            <Text color="red" bold>Delete {nameOf(pending)} permanently?</Text>
            <Button key="confirm-delete" plain hotkey="y" onPress={() => deleteList($)}>delete</Button>
            <Button key="keep" plain hotkey="n" onPress={() => update($, confirming, () => null)}>keep</Button>
          </Box>
        ) : field.kind === 'ask-personal' ? (
          chooser('Personal list? (stored in Obsidian)', [
            { key: 'personal-yes', hotkey: 'y', label: 'yes', onPress: () => place('personal') },
            { key: 'personal-no', hotkey: 'n', label: 'no', onPress: () => ask({ kind: 'ask-place' }) },
          ])
        ) : field.kind === 'ask-place' ? (
          chooser('Where?', [
            { key: 'place-local', hotkey: 'l', label: 'local (this folder)', onPress: () => place('local') },
            { key: 'place-global', hotkey: 'g', label: 'global', onPress: () => place('global') },
          ])
        ) : field.kind === 'move' ? (
          chooser(
            `Move ${key === null ? '' : nameOf(key)} to`,
            (['local', 'global', 'personal'] as const)
              .filter(scope => scope !== here)
              .map(scope => ({ key: `move-${scope}`, hotkey: scope[0] ?? '', label: scope, onPress: () => moveList($, scope) })),
          )
        ) : (
          <Box columnGap={2} flexWrap="wrap">
            {key !== null && <Button key="type" plain dimColor hotkey="i" onPress={() => resetField($)}>add task</Button>}
            <Button key="new-list" plain dimColor hotkey="n" onPress={() => ask(vault === null ? { kind: 'ask-place' } : { kind: 'ask-personal' })}>new list</Button>
            {key !== null && <Button key="move" plain dimColor hotkey="m" onPress={() => ask({ kind: 'move' })}>move list</Button>}
            {key !== null && <Button key="clear-done" plain dimColor hotkey="c" onPress={() => clearDoneTasks($)}>clear done</Button>}
            {key !== null && (
              <Button key="hide-done" plain dimColor hotkey="h" onPress={() => update($, hideDone, v => !v)}>{isHidingDone ? 'show done' : 'hide done'}</Button>
            )}
            {key !== null && <Button key="archive" plain dimColor hotkey="a" onPress={() => archive($)}>archive list</Button>}
            {key !== null && <Button key="delete-list" plain dimColor hotkey="d" onPress={() => update($, confirming, () => key)}>delete list</Button>}
            {last !== null && <Button key="undo" plain hotkey="u" onPress={() => undoLast($)}>undo: {last.label}</Button>}
          </Box>
        )}
        {problem && <Text color="red" wrap="wrap">{problem}</Text>}
        {!problem && keys.length === 0 && <Text dimColor wrap="wrap">No lists yet. Press n to create one, or run: tasks new {'<list>'} --local|--global|--personal</Text>}
        {key !== null && tasks.length === 0 && <Text dimColor>No checklist items yet. Press i and type one.</Text>}
        {isHidingDone && done > 0 && <Text dimColor>{done} done hidden</Text>}
        {shown.map(r =>
          r.kind === 'heading' ? (
            <Box key={`h${r.line}`} marginTop={1}><Text bold wrap="wrap">{r.text}</Text></Box>
          ) : r.kind === 'note' ? (
            <Box key={`n${r.line}`}><Text dimColor wrap="wrap">{r.text}</Text></Box>
          ) : (
            <Box key={`r${r.line}`} columnGap={1}>
              <Box flexGrow={1}>
                <Button key={`t${r.line}`} plain onPress={() => flip($, r)}>
                  <Text>{'  '.repeat(r.indent)}</Text>
                  <Text dimColor>{String(numberOf.get(r.line)).padStart(width)}. </Text>
                  <Text color={r.isDone ? 'green' : undefined}>{r.isDone ? '☑ ' : '☐ '}</Text>
                  <Text dimColor={r.isDone} strikethrough={r.isDone} wrap="wrap">{r.text}</Text>
                </Button>
              </Box>
              <Button key={`edit-${r.line}`} label="✎" plain dimColor onPress={() => startEdit(r)} />
              <Button key={`del-${r.line}`} label="✕" plain dimColor onPress={() => deleteTask($, r)} />
            </Box>
          ),
        )}
        {isTyping && (key !== null || field.kind === 'new-list') && (
          <Box marginTop={1} columnGap={2}>
            <Box flexGrow={1}>
              <Input
                key={fieldKey}
                label={label}
                value={field.kind === 'edit' ? field.text : undefined}
                placeholder={field.kind === 'new-list' ? 'name, e.g. PROJ-123' : field.kind === 'add' ? 'type a task, Enter adds it' : undefined}
                submitLabel={field.kind === 'edit' ? 'save' : field.kind === 'new-list' ? 'create' : 'add'}
                onSubmit={value => void submit($, value)}
              />
            </Box>
            {field.kind !== 'add' && <Button key="cancel" plain dimColor onPress={() => resetField($)}>cancel</Button>}
          </Box>
        )}
      </Box>
    )
  })
}
