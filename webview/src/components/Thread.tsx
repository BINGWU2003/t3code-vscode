import type { Message, Session } from '../../../shared/protocol'
import { AssistantRuntimeProvider, ThreadPrimitive, useExternalStoreRuntime } from '@assistant-ui/react'
import { Box, ChevronRight } from 'lucide-react'
import { run, send, useChat } from '../store'
import { ChatMessage } from './ChatMessage'
import { Composer } from './Composer'
import { useExamples, useText } from './hooks'
import { Button } from './ui/button'

function Welcome() {
  const t = useText()
  const examples = useExamples()
  return (
    <section className="welcome">
      <div className="brand">
        <Box />
      </div>
      <h1>{t('有什么可以帮你？', 'How can I help?')}</h1>
      <p className="muted">{t('离线演示 · 不会修改工作区', 'Offline demo · No workspace changes')}</p>
      <div className="examples">
        {examples.slice(0, 3).map(({ icon: Icon, label, cmd }) => (
          <Button key={cmd} onClick={() => run(`${cmd} ${label}`)}>
            <Icon />
            {label}
            <ChevronRight className="ml-auto" />
          </Button>
        ))}
      </div>
    </section>
  )
}
export function Thread({ session }: { session: Session }) {
  const isRunning = !!useChat(s => s.busy)
  const runtime = useExternalStoreRuntime({
    messages: session.messages,
    isRunning,
    convertMessage: (m: Message) => ({ id: m.id, role: m.role, content: [{ type: 'text', text: m.text }] }),
    onNew: async (m) => {
      const part = m.content[0]
      if (part.type === 'text')
        run(part.text)
    },
    onCancel: async () => send({ type: 'agent.cancel' }),
  })
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadPrimitive.Root className="thread">
        <ThreadPrimitive.Viewport className="scroll">
          {!session.messages.length && <Welcome />}
          <ThreadPrimitive.Messages components={{ Message: ChatMessage }} />
        </ThreadPrimitive.Viewport>
        <Composer />
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  )
}
