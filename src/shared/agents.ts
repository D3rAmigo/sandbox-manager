// What the app knows about the agents sbx ships (sbx v0.56, docs.docker.com/ai/sandboxes/agents/).
// The list of agents itself always comes from `sbx create --help`; an agent missing here is still
// offered, just without these extra notes. Descriptions live in the dictionaries (agent.<id>.*).

export type AgentAccess =
  /** An API key stored with `sbx secret set`, or a sign-in inside the agent on first start. */
  | 'key-or-signin'
  /** Only a stored key or token works. */
  | 'key'
  /** Sign-in inside the sandbox on first start; nothing to store beforehand. */
  | 'signin'
  /** Keys for whichever providers you want to use. */
  | 'providers'
  /** No agent: a plain shell. */
  | 'none'

export interface AgentInfo {
  id: string
  /** Product name; not translated. */
  name: string
  /** Who makes it. */
  vendor: string
  access: AgentAccess
  /** `sbx secret set` services this agent can use with an API key or token. */
  services: string[]
  /** Services whose OAuth sign-in belongs to this agent (a Claude or ChatGPT account); other agents need a key. */
  oauth?: string[]
  /** Example for "start with options" (passed after `--`), only where the agent documents a model flag. */
  argsExample?: string
  docs: string
}

const DOCS = 'https://docs.docker.com/ai/sandboxes/agents/'

export const AGENTS: AgentInfo[] = [
  {
    id: 'claude',
    name: 'Claude Code',
    vendor: 'Anthropic',
    access: 'key-or-signin',
    services: ['anthropic'],
    oauth: ['anthropic'],
    argsExample: '--model opus',
    docs: `${DOCS}claude-code/`
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    vendor: 'OpenAI',
    access: 'key-or-signin',
    services: ['openai'],
    oauth: ['openai'],
    argsExample: '--model <model>',
    docs: `${DOCS}codex/`
  },
  { id: 'copilot', name: 'GitHub Copilot CLI', vendor: 'GitHub', access: 'key', services: ['github'], docs: `${DOCS}copilot/` },
  { id: 'cursor', name: 'Cursor CLI', vendor: 'Cursor', access: 'key-or-signin', services: ['cursor'], docs: `${DOCS}cursor/` },
  { id: 'devin', name: 'Devin CLI', vendor: 'Cognition', access: 'signin', services: [], docs: `${DOCS}devin/` },
  {
    id: 'docker-agent',
    name: 'Docker Agent',
    vendor: 'Docker',
    access: 'providers',
    services: ['openai', 'anthropic', 'google', 'xai', 'nebius', 'mistral', 'openrouter'],
    docs: `${DOCS}docker-agent/`
  },
  { id: 'droid', name: 'Droid', vendor: 'Factory', access: 'key-or-signin', services: ['droid'], docs: `${DOCS}droid/` },
  { id: 'kiro', name: 'Kiro CLI', vendor: 'AWS', access: 'signin', services: [], docs: `${DOCS}kiro/` },
  {
    id: 'opencode',
    name: 'OpenCode',
    vendor: 'Open Source',
    access: 'providers',
    services: ['openai', 'anthropic', 'google', 'xai', 'groq', 'openrouter', 'github'],
    argsExample: '--model <provider/model>',
    docs: `${DOCS}opencode/`
  },
  { id: 'shell', name: 'Shell', vendor: 'bash', access: 'none', services: [], docs: `${DOCS}shell/` }
]

export function agentInfo(id: string): AgentInfo | undefined {
  return AGENTS.find((a) => a.id === id)
}

/** "Codex CLI" for known agents, the raw sbx name otherwise. */
export function agentLabel(id: string): string {
  return agentInfo(id)?.name ?? id
}

/** Agents that can use a stored secret for this service; an OAuth sign-in only serves its own agent. */
export function agentsForService(service: string, oauth = false): AgentInfo[] {
  return AGENTS.filter((a) => (oauth ? a.oauth?.includes(service) : a.services.includes(service)))
}
