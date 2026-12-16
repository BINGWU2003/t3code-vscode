import { Check, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { send, useChat } from '../store'
import { useText } from './hooks'
import { Button } from './ui/button'

export function SessionList({ close }: { close: () => void }) {
  const t = useText()
  const sessions = useChat(s => s.data.sessions)
  const [q, search] = useState('')
  const [edit, choose] = useState('')
  const [title, rename] = useState('')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const groups = [t('今天', 'Today'), t('昨天', 'Yesterday'), t('更早', 'Earlier')]
  return (
    <section className="scroll">
      <input placeholder={t('搜索会话', 'Search chats')} value={q} onChange={e => search(e.target.value)} />
      {groups.map((label, i) => {
        const rows = sessions
          .filter(
            s =>
              (s.updated >= +today ? 0 : s.updated >= +yesterday ? 1 : 2) === i
              && s.title.toLowerCase().includes(q.toLowerCase()),
          )
          .sort((a, b) => b.updated - a.updated)
        return (
          rows.length > 0 && (
            <div key={label}>
              <p className="muted mt-5 mb-2">{label}</p>
              {rows.map(s => (
                <div className="flex items-center" key={s.id}>
                  {edit === s.id
                    ? (
                        <form
                          className="flex"
                          onSubmit={(e) => {
                            e.preventDefault()
                            send({ type: 'session.rename', value: title }, s.id)
                            choose('')
                          }}
                        >
                          <input
                            autoFocus
                            maxLength={200}
                            value={title}
                            onChange={e => rename(e.target.value)}
                          />
                          <Button>
                            <Check />
                          </Button>
                        </form>
                      )
                    : (
                        <>
                          <Button
                            className="min-w-0 flex-1 justify-start"
                            onClick={() => {
                              send({ type: 'session.switch' }, s.id)
                              close()
                            }}
                          >
                            <span className="truncate">{s.title || t('新会话', 'New chat')}</span>
                          </Button>
                          <Button
                            title={t('重命名', 'Rename')}
                            onClick={() => {
                              rename(s.title)
                              choose(s.id)
                            }}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            title={t('删除', 'Delete')}
                            onClick={() => send({ type: 'session.delete' }, s.id)}
                          >
                            <Trash2 />
                          </Button>
                        </>
                      )}
                </div>
              ))}
            </div>
          )
        )
      })}
    </section>
  )
}
