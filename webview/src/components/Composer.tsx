import { ArrowUp, Paperclip, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { run, send, set, useChat } from '../store'
import { useExamples, useText } from './hooks'
import { Button } from './ui/button'

export function Composer() {
  const t = useText()
  const { mode, model, busy, files } = useChat()
  const [draft, write] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  const examples = useExamples()
  const query = draft.match(/(?:^|\s)@(\S*)$/)?.[1]
  const commands
    = draft.startsWith('/') && !draft.includes(' ') ? examples.filter(x => x.cmd.startsWith(draft)) : []
  useEffect(() => {
    if (query !== undefined && query.length <= 200)
      send({ type: 'workspace.searchFiles', value: query })
  }, [query])
  useEffect(() => {
    const el = box.current!
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [draft])
  function submit() {
    if (!busy && draft.trim()) {
      run(draft)
      write('')
    }
  }
  function insert(text: string) {
    write(text)
    box.current?.focus()
  }
  return (
    <footer>
      <div className="composer">
        {query !== undefined && (
          <div className="picker">
            {files.length
              ? files.map(f => (
                  <Button key={f} onClick={() => insert(`${draft.slice(0, draft.lastIndexOf('@'))}@${f} `)}>
                    {f}
                  </Button>
                ))
              : t('未找到文件', 'No files')}
          </div>
        )}
        {commands.length > 0 && (
          <div className="picker">
            {commands.map(x => (
              <Button key={x.cmd} onClick={() => insert(`${x.cmd} `)}>
                {x.cmd}
                {' '}
                {x.label}
              </Button>
            ))}
          </div>
        )}
        <textarea
          ref={box}
          rows={2}
          maxLength={32000}
          value={draft}
          placeholder={t('输入消息，@ 引用文件，/ 查看命令', 'Ask anything, @ files, / commands')}
          onChange={e => write(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <div className="flex items-center gap-1">
          <Button
            title={t('引用文件', 'Attach file')}
            onClick={() => insert(`${draft + (draft ? ' ' : '')}@`)}
          >
            <Paperclip />
          </Button>
          <select
            aria-label="Mode"
            value={mode}
            disabled={!!busy}
            onChange={e => set({ mode: e.target.value as typeof mode })}
          >
            <option>Agent</option>
            <option>Ask</option>
          </select>
          <select
            aria-label="Model"
            value={model}
            disabled={!!busy}
            onChange={e => set({ model: e.target.value as typeof model })}
          >
            <option>Mock Pro</option>
            <option>Mock Mini</option>
          </select>
          <Button
            variant="primary"
            className="ml-auto rounded-full shrink-0"
            title={busy ? t('停止', 'Stop') : t('发送', 'Send')}
            disabled={!busy && !draft.trim()}
            onClick={() => (busy ? send({ type: 'agent.cancel' }) : submit())}
          >
            {busy ? <Square fill="currentColor" /> : <ArrowUp />}
          </Button>
        </div>
      </div>
    </footer>
  )
}
