import { ArrowLeft, History, Plus, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { current, useText } from './components/hooks'
import { SessionList } from './components/SessionList'
import { Thread } from './components/Thread'
import { Button } from './components/ui/button'
import { connect, send, useChat } from './store'
import './style.css'

function App() {
  const t = useText()
  const session = useChat(current)
  const busy = useChat(s => s.busy)
  const [page, show] = useState('chat')
  const close = () => show('chat')
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) {
        if (busy)
          send({ type: 'agent.cancel' })
        else close()
      }
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [busy])
  if (!session)
    return null
  const history = t('历史会话', 'History')
  const settings = t('设置', 'Settings')
  return (
    <>
      <header>
        {page !== 'chat' && (
          <Button onClick={close}>
            <ArrowLeft />
          </Button>
        )}
        <strong className="truncate mr-auto">
          {page === 'history'
            ? history
            : page === 'settings'
              ? settings
              : session.title || t('新会话', 'New chat')}
        </strong>
        <Button
          disabled={!!busy}
          title={t('新建会话', 'New chat')}
          onClick={() => {
            send({ type: 'session.create' })
            close()
          }}
        >
          <Plus />
        </Button>
        <Button disabled={!!busy} title={history} onClick={() => show('history')}>
          <History />
        </Button>
        <Button disabled={!!busy} title={settings} onClick={() => show('settings')}>
          <Settings2 />
        </Button>
      </header>
      {page === 'chat'
        ? (
            <Thread key={session.id} session={session} />
          )
        : page === 'history'
          ? (
              <SessionList close={close} />
            )
          : (
              <section className="scroll">
                <h2>Mock Agent</h2>
                <p>
                  {t(
                    'Agent 模式演示工具与审批，Ask 模式仅生成文本。Mini 回复更快。',
                    'Agent simulates tools and approvals. Ask only returns text. Mini streams faster.',
                  )}
                </p>
                <p className="mt-4">
                  {t(
                    '快捷键：Enter 发送，Shift + Enter 换行，Esc 停止。',
                    'Enter to send, Shift + Enter for a new line, Esc to stop.',
                  )}
                </p>
              </section>
            )}
    </>
  )
}
connect().then(() => createRoot(document.getElementById('root')!).render(<App />))
