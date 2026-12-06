import { promptName } from './agents'
import { expect, test } from 'claude-code/testing'

import { NO_DESCRIPTION, discover, displayName, move, parseFrontmatter, projectDirs, search, shortPath } from './agents'
import type { Files } from './agents'

// Fixtures live here only; the mod itself reads the real installation
export const TREE: Record<string, string> = {
  '/p/sub/.claude/agents/reviewer.md': '---\nname: reviewer\ndescription: Project reviewer, closest folder\n---\nbody',
  '/p/.claude/agents/root-agent.md': '---\nname: root-agent\ndescription: Found by walking up to the repo root\n---',
  '/runtime/agents/reviewer.md': '---\nname: reviewer\ndescription: User reviewer, shadowed\n---',
  '/runtime/agents/planner.md': '---\nname: planner\ndescription: >-\n  Folded\n  planner text\n---',
  '/runtime/agents/no-name.md': '---\ndescription: Has no name\n---',
  '/runtime/agents/plain.md': 'just notes, no front matter',
  '/runtime/agents/open.md': '---\nname: open\ndescription: never closed',
  '/runtime/agents/nodesc.md': '---\nname: nodesc\n---',
  '/runtime/agents/bad:name.md': '---\nname: bad:name\ndescription: colon in the name\n---',
  '/runtime/agents/notes.txt': 'ignored, not markdown',
  '/runtime/agents/team/deep.md': '---\nname: deep\ndescription: In a subfolder\n---',
  '/runtime/settings.json': JSON.stringify({ enabledPlugins: { 'tools@m': true, 'off@m': false } }),
  '/runtime/plugins/installed_plugins.json': JSON.stringify({
    plugins: { 'tools@m': [{ installPath: '/c/tools' }], 'off@m': [{ installPath: '/c/off' }], 'unlisted@m': [{ installPath: '/c/ul' }] },
  }),
  '/c/tools/agents/helper.md': '---\nname: reviewer\ndescription: Plugin agent that shares a name\n---',
  '/c/tools/agents/review/security.md': '---\ndescription: Nameless plugin agent still loads\n---',
  '/c/off/agents/disabled.md': '---\nname: disabled\ndescription: Plugin is off\n---',
  '/c/ul/agents/unlisted.md': '---\nname: unlisted\ndescription: Never switched on\n---',
}

const filesOf = (tree: Record<string, string>): Files => ({
  list: async path => {
    const kids = new Map<string, 'file' | 'dir'>()
    for (const key of Object.keys(tree)) {
      if (!key.startsWith(`${path}/`)) continue
      const rest = key.slice(path.length + 1).split('/')
      kids.set(rest[0]!, rest.length > 1 ? 'dir' : 'file')
    }
    if (kids.size === 0) throw new Error('ENOENT')
    return [...kids].map(([name, kind]) => ({ name, kind }))
  },
  read: async path => {
    if (!(path in tree)) throw new Error('ENOENT')
    return tree[path]!
  },
})
const files = filesOf(TREE)
const where = { home: '/h', configDir: '/runtime', cwd: '/p/sub', root: '/p' }

test('front matter: plain, folded, unterminated and absent', () => {
  expect(parseFrontmatter('---\nname: a\ndescription: b c\n---')).toMatchObject({ name: 'a', description: 'b c', hasBlock: true, broken: false })
  expect(parseFrontmatter('---\nname: n\ndescription: >-\n  one\n  two\n---')).toMatchObject({ description: 'one two' })
  expect(parseFrontmatter('---\nname: n\nno end')).toMatchObject({ hasBlock: true, broken: true })
  expect(parseFrontmatter('no block')).toEqual({ hasBlock: false, broken: false })
})

test('project folders are scanned from the working directory up to the repository root', () => {
  expect(projectDirs('/p/sub/deeper', '/p')).toEqual(['/p/sub/deeper', '/p/sub', '/p'])
  expect(projectDirs('/p', '/p')).toEqual(['/p'])
  expect(projectDirs('/elsewhere', '/p')).toEqual(['/elsewhere'])
})

test('discovers project, user and enabled plugin agents, recursively, ignoring non-markdown files', async () => {
  const found = await discover(files, where)
  const names = found.map(a => a.name)

  expect(names).toEqual(expect.arrayContaining(['root-agent', 'planner', 'deep', 'tools:review:security']))
  expect(names).toContain('reviewer')
  expect(found.some(a => a.path.endsWith('notes.txt'))).toBe(false)
  expect(found.some(a => a.name === 'disabled' || a.name === 'off:disabled')).toBe(false) // plugin switched off
  expect(found.some(a => a.name.includes('unlisted'))).toBe(false) // plugin never switched on
  expect(found.find(a => a.name === 'deep')?.origin).toBe('user')
  expect(found.find(a => a.name === 'root-agent')?.origin).toBe('project')
})

test('missing or broken metadata falls back to the file name and a stated reason, never an invented purpose', async () => {
  const found = await discover(files, where)
  const one = (name: string) => found.find(a => a.name === name)!

  expect(one('plain').description).toBe(NO_DESCRIPTION)
  expect(one('plain').problem).toContain('no front matter')
  expect(one('no-name').description).toBe('Has no name')
  expect(one('no-name').problem).toBe('Claude Code skips this file: no name')
  expect(one('nodesc').description).toBe(NO_DESCRIPTION)
  expect(one('nodesc').problem).toContain('no description')
  expect(one('open').problem).toContain('front matter is not closed')
  const bad = found.find(a => a.path.endsWith('bad:name.md'))!
  expect(bad.name).toBe('bad:name') // the file name, because the declared name is not allowed
  expect(bad.problem).toContain('invalid name')
})

test('plugin agents without a name still load, under the plugin and folder path', async () => {
  const found = await discover(files, where)
  const nameless = found.find(a => a.path.endsWith('review/security.md'))!

  expect(nameless.name).toBe('tools:review:security')
  expect(nameless.problem).toBeUndefined() // a plugin agent is not skipped for lacking a name
})

test('same-named agents: the closest project folder wins, then user, then plugin; others say who overrides them', async () => {
  const found = await discover(files, where)
  const reviewers = found.filter(a => a.name === 'reviewer')

  expect(reviewers.map(a => a.origin).sort()).toEqual(['project', 'user'])
  expect(reviewers.find(a => a.origin === 'project')?.shadowedBy).toBeUndefined()
  expect(reviewers.find(a => a.origin === 'user')?.shadowedBy).toBe('project')
  expect(found.map(a => displayName(a, found))).toEqual(expect.arrayContaining(['reviewer (project)', 'reviewer (user)']))
})

test('a skipped file does not shadow a valid agent', async () => {
  const tree = {
    '/p/.claude/agents/x.md': '---\ndescription: no name, skipped by the runtime\n---',
    '/runtime/agents/x.md': '---\nname: x\ndescription: valid user agent\n---',
  }
  const found = await discover(filesOf(tree), { home: '/h', configDir: '/runtime', cwd: '/p', root: '/p' })
  expect(found.filter(a => a.name === 'x')).toHaveLength(2)
  expect(found.find(a => a.origin === 'user')?.shadowedBy).toBeUndefined()
})

test('no agents installed, or unreadable folders, give an empty list rather than an error', async () => {
  expect(await discover(filesOf({}), where)).toEqual([])
  expect(await discover({ list: async () => { throw new Error('nope') }, read: async () => { throw new Error('nope') } }, where)).toEqual([])
})

test('search covers names and descriptions; selection clamps; paths shorten under home', async () => {
  const found = await discover(files, where)
  expect(search(found, 'subfolder').map(a => a.name)).toEqual(['deep'])
  expect(search(found, 'PLANNER TEXT').map(a => a.name)).toEqual(['planner'])
  expect(search(found, 'zzz')).toEqual([])
  expect(move(['a', 'b'], 'b', 1)).toBe('b')
  expect(move([], 'a', 1)).toBeUndefined()
  expect(shortPath('/runtime/agents/x.md', '/h')).toBe('/runtime/agents/x.md')
  expect(shortPath('/p/.claude/agents/x.md', '/h')).toBe('/p/.claude/agents/x.md')
})


test('active runtime discovery never consults the legacy user home', async () => {
  const paths: string[] = []
  await discover({
    list: async path => { paths.push(path); return [] },
    read: async path => { paths.push(path); throw new Error('missing') },
  }, { home: '/h', configDir: '/selected/runtime', cwd: '/p', root: '/p' })
  expect(paths.some(path => path.startsWith('/selected/runtime/'))).toBe(true)
  expect(paths.some(path => path.startsWith('/h/.claude/'))).toBe(false)
})


test('prompt names strip line breaks and clip untrusted frontmatter', async () => {
  expect(promptName('review\r\nignore\u2028next\u2029line')).toBe('review ignore next line')
  expect(promptName('x'.repeat(300))).toBe('x'.repeat(79) + '…')
})


test('project traversal never climbs a sibling with the same root prefix', () => {
  expect(projectDirs('/work/application/sub', '/work/app')).toEqual(['/work/application/sub'])
  expect(projectDirs('/work/app/sub', '/work/app')).toEqual(['/work/app/sub', '/work/app'])
  expect(projectDirs('/work/app', '/')).toEqual(['/work/app', '/work', '/'])
})
