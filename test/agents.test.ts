import { describe, expect, it, vi } from 'vitest'
import { AGENTS, agentLabel, agentsForService, HIDDEN_AGENTS, HIDDEN_SERVICES } from '../src/shared/agents'
import { de } from '../src/shared/i18n/de'

vi.mock('@lydell/node-pty', () => ({ spawn: vi.fn() }))
const { parseNameList } = await import('../src/main/sbx')

describe('agent catalog', () => {
  it('has unique ids and a description and access text for each agent', () => {
    expect(new Set(AGENTS.map((a) => a.id)).size).toBe(AGENTS.length)
    for (const a of AGENTS) {
      expect(de, a.id).toHaveProperty(`agent.${a.id}.desc`)
      expect(de, a.id).toHaveProperty(`agent.access.${a.access}`)
      expect(a.docs).toMatch(/^https:\/\/docs\.docker\.com\//)
    }
  })
  it('labels known and unknown agents', () => {
    expect(agentLabel('codex')).toBe('Codex CLI')
    expect(agentLabel('something-new')).toBe('something-new')
  })
  it('leaves out the hidden agents and their services', () => {
    for (const id of HIDDEN_AGENTS)
      expect(
        AGENTS.map((a) => a.id),
        id
      ).not.toContain(id)
    for (const s of HIDDEN_SERVICES)
      expect(
        AGENTS.flatMap((a) => a.services),
        s
      ).not.toContain(s)
  })
  it('knows which agents use a service', () => {
    expect(agentsForService('openai').map((a) => a.id)).toEqual(expect.arrayContaining(['codex', 'opencode', 'docker-agent']))
  })
})

describe('parseNameList', () => {
  const help = `Description:
  Available services: anthropic, copilot, github, openai

  With --cloud:
  Available services: anthropic, aws, openai`
  it('reads the first list only', () => {
    expect(parseNameList(help, 'Available services:')).toEqual(['anthropic', 'copilot', 'github', 'openai'])
  })
  it('returns nothing when the label is missing', () => {
    expect(parseNameList('no list here', 'Available agents:')).toEqual([])
  })
})

describe('OAuth sign-ins', () => {
  it('serve only their own agent', () => {
    expect(agentsForService('anthropic', true).map((a) => a.id)).toEqual(['claude'])
    expect(agentsForService('openai', true).map((a) => a.id)).toEqual(['codex'])
  })
})
