import { z } from 'zod'

const envelope = z.object({ sessionId: z.string(), requestId: z.string().min(1) })
const action = z.discriminatedUnion('type', [
  z.object({
    type: z.enum([
      'ready',
      'agent.cancel',
      'session.create',
      'session.switch',
      'session.delete',
      'tool.approve',
      'tool.reject',
    ]),
  }),
  z.object({ type: z.enum(['session.rename', 'workspace.searchFiles']), value: z.string().max(200) }),
  z.object({
    type: z.literal('agent.run'),
    text: z.string().trim().min(1).max(32000),
    lang: z.enum(['en', 'zh']),
    mode: z.enum(['Ask', 'Agent']),
    model: z.enum(['Mock Pro', 'Mock Mini']),
    retry: z.boolean().optional(),
  }),
])
export const command = envelope.and(action)
export type Action = z.infer<typeof action>
export type Command = z.infer<typeof command>
export const event = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['agent.started', 'agent.completed', 'agent.cancelled']) }),
  z.object({ type: z.enum(['agent.text.delta', 'agent.reasoning.delta', 'agent.error']), value: z.string() }),
  z.object({
    type: z.literal('agent.tool.start'),
    name: z.string(),
    args: z.string(),
    approval: z.boolean(),
  }),
  z.object({ type: z.literal('agent.tool.result'), value: z.string() }),
])
export type AgentEvent = z.infer<typeof event>
const tool = z.object({
  name: z.string(),
  args: z.string(),
  status: z.enum(['pending', 'running', 'done']),
  result: z.string().optional(),
})
const message = z.object({
  id: z.string(),
  role: z.enum(['assistant', 'user']),
  text: z.string(),
  reasoning: z.string(),
  tools: z.array(tool),
  error: z.string().optional(),
  cancelled: z.boolean().optional(),
})
const session = z.object({
  id: z.string(),
  title: z.string(),
  updated: z.number(),
  messages: z.array(message),
})
export const state = z.object({ current: z.string(), sessions: z.array(session) })
export type State = z.infer<typeof state>
export type Message = z.infer<typeof message>
export type Session = z.infer<typeof session>
export const response = envelope.and(
  z.union([
    z.object({ type: z.literal('session.updated'), data: state, busy: z.string(), locale: z.string() }),
    z.object({ type: z.literal('workspace.files'), files: z.array(z.string()) }),
    event,
  ]),
)
export type Response = z.infer<typeof response>
export interface Bridge {
  send: (c: Command) => void
  listen: (fn: (r: Response) => void) => void
}
