export const hosts = {
  codex: { instructions: 'AGENTS.md', skills: '.agents/skills' },
  claude: { instructions: 'CLAUDE.md', skills: '.claude/skills' }
} as const

export type Host = keyof typeof hosts
