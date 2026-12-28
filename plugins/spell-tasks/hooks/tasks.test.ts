import { expect, test } from 'claude-code/testing'

import { addTask, canUndo, cleanItem, clearDone, defaultListsFolder, editTask, firstPinned, isListName, isPinned, keyFor, parse, pick, PINNED_MARKER, pickVault, registryVaults, removeTask, scopeOfKey, toggle, vaultSubfolder, withFrontmatter, withoutFrontmatter } from './tasks'

const DOC = '# A. Files\n- [x] one\n- [ ] two\n  - [ ] sub\nprose\n'

test('parses headings, tasks and nesting', async () => {
  const rows = parse(DOC)
  expect(rows.length).toBe(5)
  expect(rows[0]).toEqual({ kind: 'heading', line: 0, text: 'A. Files' })
  expect(rows[1]).toEqual({ kind: 'task', line: 1, indent: 0, isDone: true, text: 'one' })
  expect(rows[3]).toEqual({ kind: 'task', line: 3, indent: 1, isDone: false, text: 'sub' })
  expect(rows[4]).toEqual({ kind: 'note', line: 4, text: 'prose' })
})

test('toggles only the expected line', async () => {
  expect(toggle(DOC, 2, 'two')).toBe(DOC.replace('- [ ] two', '- [x] two'))
  expect(toggle(DOC, 1, 'one')).toBe(DOC.replace('- [x] one', '- [ ] one'))
  expect(toggle(DOC, 2, 'changed')).toBe(undefined)
})

test('picks the list matching the branch', async () => {
  const lists = [{ name: 'PROJ-123', mtimeMs: 1 }, { name: 'other', mtimeMs: 2 }]
  expect(pick(lists, 'PROJ-123-checkout-rework')).toBe('PROJ-123')
  expect(pick(lists, 'master')).toBe('other')
  expect(pick([], 'x')).toBe(null)
})

const PINNED = `# exclusions\n${PINNED_MARKER}\n- [ ] keep\n`

test('a list is pinned by a marker line of its own', async () => {
  expect(isPinned(PINNED)).toBe(true)
  expect(isPinned(PINNED.replaceAll('\n', '\r\n'))).toBe(true)
  expect(isPinned(`  ${PINNED_MARKER}  `)).toBe(true)
  expect(isPinned(`see ${PINNED_MARKER} here`)).toBe(false)
  expect(isPinned('')).toBe(false)
  expect(isPinned(DOC)).toBe(false)
})

test('the marker line is neither shown nor touched', async () => {
  expect(parse(PINNED).map(r => r.kind)).toEqual(['heading', 'task'])
  expect(toggle(PINNED, 2, 'keep')).toBe(PINNED.replace('- [ ] keep', '- [x] keep'))
  expect(toggle(PINNED, 1, PINNED_MARKER)).toBe(undefined)
})

test('the first pinned list wins, in the order given', async () => {
  const entries = [
    { key: 'p:plain', text: DOC },
    { key: 'p:mine', text: PINNED },
    { key: 'g:shared', text: PINNED },
  ]
  expect(firstPinned(entries)).toBe('p:mine')
  expect(firstPinned(entries.slice(2))).toBe('g:shared')
  expect(firstPinned([{ key: 'g:PROJ-1', text: DOC }])).toBe(null)
  expect(firstPinned([])).toBe(null)
})

test('an item is one trimmed line', async () => {
  expect(cleanItem('  buy milk \r\n  and eggs\n')).toBe('buy milk and eggs')
  expect(cleanItem(' \n ')).toBe('')
})

test('list names follow the CLI rule', async () => {
  expect(isListName('PROJ-123_v1.2')).toBe(true)
  expect(isListName('')).toBe(false)
  expect(isListName('a/b')).toBe(false)
  expect(isListName('two words')).toBe(false)
})

test('a new task goes at the end with one newline', async () => {
  expect(addTask('', 'x')).toBe('- [ ] x\n')
  expect(addTask('# A', 'x')).toBe('# A\n- [ ] x\n')
  expect(addTask('# A\n- [ ] a\n\n\n', 'x')).toBe('# A\n- [ ] a\n- [ ] x\n')
  expect(addTask(`# A\n${PINNED_MARKER}\n`, 'x')).toBe(`# A\n${PINNED_MARKER}\n- [ ] x\n`)
})

const TREE = '# T\n- [ ] parent\n  - [x] child\n\t- [ ] tab child\n - [ ] one space\n- [ ] next\n'

test('deleting a task takes its nested subtasks', async () => {
  expect(removeTask(TREE, 1, 'parent')).toBe('# T\n- [ ] next\n')
  expect(removeTask(TREE, 2, 'child')).toBe('# T\n- [ ] parent\n\t- [ ] tab child\n - [ ] one space\n- [ ] next\n')
  expect(removeTask('- [ ] a\n  note\n  - [ ] b\n', 0, 'a')).toBe('  note\n  - [ ] b\n')
  expect(removeTask(TREE, 1, 'other')).toBe(undefined)
  expect(removeTask(TREE, 0, '# T')).toBe(undefined)
})

test('editing keeps indent and state', async () => {
  expect(editTask(TREE, 2, 'child', 'kid')).toBe(TREE.replace('  - [x] child', '  - [x] kid'))
  expect(editTask(TREE, 2, 'stale', 'kid')).toBe(undefined)
  expect(editTask(TREE, 2, 'child', '')).toBe(undefined)
})

test('clearing done removes done tasks with their subtrees', async () => {
  expect(clearDone(TREE)).toEqual({ text: '# T\n- [ ] parent\n\t- [ ] tab child\n - [ ] one space\n- [ ] next\n', removed: 1 })
  expect(clearDone('- [x] a\n  - [ ] b\n- [ ] c')).toEqual({ text: '- [ ] c', removed: 2 })
  expect(clearDone(DOC)).toEqual({ text: '# A. Files\n- [ ] two\n  - [ ] sub\nprose\n', removed: 1 })
  expect(clearDone('- [ ] open\n')).toEqual({ text: '- [ ] open\n', removed: 0 })
})

test('undo only while the file is what the delete left', async () => {
  expect(canUndo('after', 'after')).toBe(true)
  expect(canUndo('edited', 'after')).toBe(false)
  expect(canUndo(null, null)).toBe(true)
  expect(canUndo('recreated', null)).toBe(false)
  expect(canUndo(null, 'after')).toBe(false)
})

test('global lists default to the harness state folder', async () => {
  expect(defaultListsFolder('/ai')).toBe('/ai/state/tasks')
  expect(defaultListsFolder('/ai/')).toBe('/ai/state/tasks')
  expect(defaultListsFolder(undefined)).toBe('~/.spellbook/state/tasks')
  expect(defaultListsFolder('')).toBe('~/.spellbook/state/tasks')
})

test('list keys round-trip through their scope, and legacy p: and g: keys stay valid', async () => {
  for (const scope of ['local', 'global', 'personal'] as const) expect(scopeOfKey(keyFor(scope, 'x'))).toBe(scope)
  expect(keyFor('local', 'a')).toBe('p:a')
  expect(keyFor('global', 'a')).toBe('g:a')
  expect(keyFor('personal', 'a')).toBe('o:a')
})

test('the Obsidian registry lists vaults as an object, or an array; junk gives none', async () => {
  expect(registryVaults('{"vaults":{"a1":{"path":"/v/one/","open":true},"b2":{"path":"/v/two"}}}')).toEqual([
    { path: '/v/one', isOpen: true },
    { path: '/v/two', isOpen: false },
  ])
  expect(registryVaults('{"vaults":[{"path":"/v/one"}]}')).toEqual([{ path: '/v/one', isOpen: false }])
  expect(registryVaults('not json')).toEqual([])
  expect(registryVaults('{"vaults":{"a":{"path":3}}}')).toEqual([])
})

test('a vault is picked only when it is the single open one, or the single one', async () => {
  const v = (path: string, isOpen = false) => ({ path, isOpen })
  expect(pickVault([v('/a'), v('/b', true)])).toBe('/b')
  expect(pickVault([v('/a')])).toBe('/a')
  expect(pickVault([v('/a'), v('/b')])).toBe(null)
  expect(pickVault([v('/a', true), v('/b', true)])).toBe(null)
  expect(pickVault([])).toBe(null)
})

test('the vault subfolder is relative and stays inside the vault', async () => {
  expect(vaultSubfolder(undefined)).toBe('Tasks')
  expect(vaultSubfolder(' 10-notes/Tasks/ ')).toBe('10-notes/Tasks')
  expect(vaultSubfolder('/etc')).toBe(null)
  expect(vaultSubfolder('C:\\x')).toBe(null)
  expect(vaultSubfolder('a/../b')).toBe(null)
  expect(vaultSubfolder('a//b')).toBe('a/b')
})

test('a list gets Obsidian properties once', async () => {
  const withProps = withFrontmatter('# a\n- [ ] x\n', '2026-11-16')
  expect(withProps).toBe('---\ntags: [reference]\ncreated: 2026-11-16\n---\n\n# a\n- [ ] x\n')
  expect(withFrontmatter(withProps, '2030-01-01')).toBe(withProps)
  expect(parse(withProps).map(r => r.kind)).toEqual(['heading', 'task'])
})

test('a list leaving the vault loses only the properties it was given', async () => {
  const plain = '# a\n- [ ] x\n'
  expect(withoutFrontmatter(withFrontmatter(plain, '2026-11-16'))).toBe(plain)
  expect(withoutFrontmatter(plain)).toBe(plain)
  const own = '---\ntags: [project]\n---\n\n# a\n'
  expect(withoutFrontmatter(own)).toBe(own)
})
