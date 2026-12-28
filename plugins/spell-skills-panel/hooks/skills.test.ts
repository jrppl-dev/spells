import { promptName } from './skills'
import { expect, test } from 'claude-code/testing'

import { discover, displayName, move, parseFrontmatter, repoFromUrl, search } from './skills'
import type { Files } from './skills'

// Fixtures live here only; the mod itself reads the real installation
export const TREE: Record<string, string> = {
  '/p/.claude/skills/shared/SKILL.md': '---\nname: shared\ndescription: Project copy\n---\nbody',
  '/p/.claude/skills/proj-only/SKILL.md': '---\ndescription: "Quoted description"\n---\nno name here',
  '/runtime/skills/shared/SKILL.md': '---\nname: shared\ndescription: >-\n  Folded user\n  description\n---\nbody',
  '/runtime/skills/.DS_Store': 'not a folder',
  '/runtime/settings.json': JSON.stringify({ enabledPlugins: { 'superpowers@official': true, 'ponytail@ponytail': true, 'my@local': true, 'nometa@nowhere': true, 'bare@nowhere': true, 'off@x': false } }),
  '/p/.claude/settings.local.json': JSON.stringify({ enabledPlugins: { 'nometa@nowhere': false } }),
  '/runtime/plugins/installed_plugins.json': JSON.stringify({
    plugins: {
      'superpowers@official': [{ installPath: '/c/sp' }],
      'ponytail@ponytail': [{ installPath: '/c/pt' }],
      'my@local': [{ installPath: '/c/my' }],
      'nometa@nowhere': [{ installPath: '/c/nm' }],
      'bare@nowhere': [{ installPath: '/c/bare' }],
      'off@x': [{ installPath: '/c/off' }],
      'unlisted@x': [{ installPath: '/c/ul' }],
    },
  }),
  '/runtime/plugins/known_marketplaces.json': JSON.stringify({
    official: { source: { source: 'github', repo: 'anthropics/official' } },
    ponytail: { source: { source: 'github', repo: 'Dietrich/ponytail' } },
    local: { source: { source: 'directory', path: '/x' } },
  }),
  '/c/sp/.claude-plugin/plugin.json': JSON.stringify({ name: 'superpowers', repository: 'https://github.com/obra/superpowers' }),
  '/c/sp/skills/brainstorming/SKILL.md': '---\nname: brainstorming\ndescription: Plan first\n---',
  '/c/pt/.claude-plugin/plugin.json': JSON.stringify({ name: 'ponytail' }),
  '/c/pt/skills/ponytail/SKILL.md': '---\nname: ponytail\ndescription: Lazy dev\n---',
  '/c/my/.claude-plugin/plugin.json': JSON.stringify({ name: 'my-skills' }),
  '/c/my/skills/my-handoff/SKILL.md': '---\nname: my-handoff\ndescription: Handoff\n---',
  '/c/bare/skills/bare-skill/SKILL.md': '---\nname: bare-skill\ndescription: Plugin with no manifest at all\n---',
  '/c/off/skills/disabled-one/SKILL.md': '---\nname: disabled-one\ndescription: Plugin switched off\n---',
  '/c/ul/skills/unlisted-one/SKILL.md': '---\nname: unlisted-one\ndescription: Not in enabledPlugins\n---',
  '/c/nm/skills/mystery/SKILL.md': '---\nname: mystery\ndescription: No metadata at all\n---',
}

const files: Files = {
  list: async path => {
    const names = new Set(Object.keys(TREE).filter(k => k.startsWith(`${path}/`)).map(k => k.slice(path.length + 1).split('/')[0]!))
    if (names.size === 0) throw new Error('ENOENT')
    return [...names]
  },
  read: async path => {
    if (!(path in TREE)) throw new Error('ENOENT')
    return TREE[path]!
  },
}
const where = { home: '/h', configDir: '/runtime', cwd: '/p', root: '/p' }

test('frontmatter: plain, quoted and folded values, missing block', () => {
  expect(parseFrontmatter('---\nname: a\ndescription: b c\n---\nx')).toEqual({ name: 'a', description: 'b c' })
  expect(parseFrontmatter('---\ndescription: "q"\n---')).toEqual({ description: 'q' })
  expect(parseFrontmatter('---\nname: n\ndescription: >-\n  one\n  two\n---')).toEqual({ name: 'n', description: 'one two' })
  expect(parseFrontmatter('no frontmatter')).toEqual({})
})

test('repositories come only from github.com metadata, never from names', () => {
  expect(repoFromUrl('https://github.com/obra/superpowers')?.url).toBe('https://github.com/obra/superpowers')
  expect(repoFromUrl('git+https://github.com/a/b.git')).toMatchObject({ owner: 'a', name: 'b' })
  expect(repoFromUrl('git' + '@github.com:a/b.git')).toMatchObject({ owner: 'a', name: 'b' })
  expect(repoFromUrl('github:a/b')).toMatchObject({ owner: 'a', name: 'b' })
  expect(repoFromUrl({ url: 'https://github.com/a/b/tree/main' })).toMatchObject({ owner: 'a', name: 'b' })
  expect(repoFromUrl('https://gitlab.com/a/b')).toBeNull()
  expect(repoFromUrl('owner/name')).toBeNull()
  expect(repoFromUrl('https://github.com/a/../b')).toBeNull()
  expect(repoFromUrl(undefined)).toBeNull()
})

test('discovers project, user and plugin skills with their sources', async () => {
  const found = await discover(files, where)
  const by = (name: string) => found.filter(s => s.name === name)

  expect(found.map(s => s.name)).toEqual(['bare:bare-skill', 'my:my-handoff', 'ponytail:ponytail', 'proj-only', 'shared', 'shared', 'superpowers:brainstorming']) // nometa is switched off by the project's local settings; off@x is explicitly off and unlisted@x is not enabled
  expect(by('proj-only')[0]).toMatchObject({ origin: 'project', description: 'Quoted description', repo: null }) // missing name falls back to the folder
  expect(by('shared').map(s => [s.origin, s.description]).sort()).toEqual([['project', 'Project copy'], ['user', 'Folded user description']])
  expect(found.some(s => s.name === '.DS_Store')).toBe(false)
})

test('plugin repository: manifest wins, then marketplace github source, otherwise unknown', async () => {
  const found = await discover(files, where)
  const repo = (name: string) => found.find(s => s.name === name)?.repo

  expect(repo('superpowers:brainstorming')).toMatchObject({ owner: 'obra', name: 'superpowers' }) // not anthropics/official
  expect(repo('my:my-handoff')).toBeNull() // directory marketplace: local
  expect(repo('ponytail:ponytail')).toMatchObject({ owner: 'Dietrich', name: 'ponytail' }) // from the marketplace's github source
  expect(repo('bare:bare-skill')).toBeNull() // no manifest, unknown marketplace: not guessed from the name
})

test('duplicate names show their source; unique names stay plain', async () => {
  const found = await discover(files, where)
  const names = found.map(s => displayName(s, found))

  expect(names).toContain('shared (project)')
  expect(names).toContain('shared (user)')
  expect(names).toContain('proj-only')
})

test('missing folders and unreadable manifests yield an empty list, not an error', async () => {
  expect(await discover({ list: async () => { throw new Error('nope') }, read: async () => { throw new Error('nope') } }, where)).toEqual([])
})

test('search covers name, description, plugin and repository; selection clamps', async () => {
  const found = await discover(files, where)
  expect(search(found, 'plan first').map(s => s.name)).toEqual(['superpowers:brainstorming'])
  expect(search(found, 'obra/').map(s => s.name)).toEqual(['superpowers:brainstorming'])
  expect(search(found, 'zzz')).toEqual([])
  expect(move(['a', 'b'], 'b', 1)).toBe('b')
  expect(move(['a', 'b'], 'gone', 1)).toBe('a')
})

test('plugin enablement: later settings layers override earlier ones; no settings means every installed plugin counts', async () => {
  const names = async (f: Files, w = where) => (await discover(f, w)).map(x => x.name)

  const noProject = await names(files, { ...where, cwd: '/nowhere', root: '/nowhere' })
  expect(noProject).toContain('nometa:mystery') // user settings enable it
  expect(await names(files)).not.toContain('nometa:mystery') // the project's local settings switch it off
  expect(noProject).not.toContain('off:disabled-one') // explicitly false
  expect(noProject).not.toContain('unlisted:unlisted-one') // never switched on

  const bare: Files = { list: files.list, read: async path => (/settings(\.local)?\.json$/.test(path) ? Promise.reject(new Error('ENOENT')) : files.read(path)) }
  const everything = await names(bare)
  expect(everything).toContain('off:disabled-one')
  expect(everything).toContain('unlisted:unlisted-one')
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
