import type { Message } from '../../../shared/protocol'
import { useAuiState } from '@assistant-ui/react'
import { Check, Copy, FileCode2, LoaderCircle, RotateCw, Square } from 'lucide-react'
import { useState } from 'react'
import Markdown from 'react-markdown'
import highlight from 'rehype-highlight'
import gfm from 'remark-gfm'
import { run, send, useChat } from '../store'
import { current, useText } from './hooks'
import { Button } from './ui/button'

function CopyButton({ text }: { text: string }) {
  const [done, mark] = useState(false)
  const t = useText()
  return (
    <Button
      title={t('复制', 'Copy')}
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        mark(true)
        setTimeout(() => mark(false), 1500)
      }}
    >
      {done ? <Check /> : <Copy />}
    </Button>
  )
}
function ToolCall({ item, stopped }: { item: Message['tools'][number], stopped?: boolean }) {
  const t = useText()
  const pending = item.status === 'pending' && !stopped
  return (
    <details open={pending} className="tool">
      <summary>
        {stopped && item.status !== 'done'
          ? (
              <Square />
            )
          : item.status === 'running'
            ? (
                <LoaderCircle className="animate-spin" />
              )
            : pending
              ? (
                  <FileCode2 />
                )
              : (
                  <Check />
                )}
        {item.name}
        {' '}
        <span className="truncate">{item.args.split('\n')[0]}</span>
      </summary>
      {item.args.split('\n').map(line => (
        <div className={line.startsWith('+') ? 'add' : line.startsWith('-') ? 'remove' : ''} key={line}>
          <code>{line}</code>
        </div>
      ))}
      {item.result && <pre>{item.result}</pre>}
      {pending && (
        <div className="flex justify-end gap-2 mt-3">
          <Button onClick={() => send({ type: 'tool.reject' })}>{t('拒绝', 'Reject')}</Button>
          <Button variant="primary" onClick={() => send({ type: 'tool.approve' })}>
            {t('允许模拟执行', 'Approve simulation')}
          </Button>
        </div>
      )}
    </details>
  )
}
export function ChatMessage() {
  const t = useText()
  const index = useAuiState(s => s.message.index)
  const { messages } = useChat(current)
  const busy = useChat(s => s.busy)
  const m = messages[index]
  if (!m)
    return null
  if (m.role === 'user')
    return <div className="user">{m.text}</div>
  return (
    <article>
      {m.reasoning && (
        <details>
          <summary>{t('模拟思考过程', 'Simulated reasoning')}</summary>
          {m.reasoning}
        </details>
      )}
      {m.tools.map((item, i) => (
        <ToolCall key={i} item={item} stopped={m.cancelled || !!m.error} />
      ))}
      <div className="md">
        <Markdown
          remarkPlugins={[gfm]}
          rehypePlugins={[highlight]}
          components={{
            pre: ({ children, node }) => (
              <pre>
                <CopyButton
                  text={m.text
                    .slice(node?.position?.start.offset, node?.position?.end.offset)
                    .replace(/^\x60{3}[^\n]*\n/, '')
                    .replace(/\n?\x60{3}$/, '')}
                />
                {children}
              </pre>
            ),
            img: () => null,
          }}
        >
          {m.text}
        </Markdown>
      </div>
      {m.error && <p className="remove">{m.error}</p>}
      {m.cancelled && <p>{t('已停止', 'Stopped')}</p>}
      {busy && index === messages.length - 1
        ? (
            <span className="pulse" />
          )
        : (
            <div className="flex muted">
              {m.text && <CopyButton text={m.text} />}
              {!busy && index === messages.length - 1 && (
                <Button title={t('重新生成', 'Regenerate')} onClick={() => run(messages[index - 1].text, true)}>
                  <RotateCw />
                  {m.error && t('重试', 'Retry')}
                </Button>
              )}
            </div>
          )}
    </article>
  )
}
