export type Repo = { owner: string; name: string; url: string }

export type Skill = {
  id: string
  name: string
  description: string
  origin: 'project' | 'user' | 'plugin'
  plugin?: string
  repo: Repo | null
}


declare module 'claude-code' {
  interface PluginState {
    'spell-skills-panel': {
      skills: Skill[] | null
      problem: string | null
      query: string
      selected: string | null
      isSearching: boolean
      background: string
      pinned: string[]
    }
  }
}
