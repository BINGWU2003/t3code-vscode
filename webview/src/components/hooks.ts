import { FileCode2, FolderSearch, RotateCw, Terminal } from 'lucide-react'
import { useChat } from '../store'

export function useText() {
  const lang = useChat(s => s.lang)
  return (zh: string, en: string) => (lang === 'zh' ? zh : en)
}
export function current(s: ReturnType<typeof useChat.getState>) {
  return s.data.sessions.find(x => x.id === s.data.current)!
}
export function useExamples() {
  const t = useText()
  return [
    { icon: FolderSearch, label: t('分析示例项目', 'Analyze sample project'), cmd: '/analyze' },
    { icon: FileCode2, label: t('模拟修改代码', 'Simulate a code edit'), cmd: '/edit' },
    { icon: Terminal, label: t('演示工具调用', 'Explore tool calls'), cmd: '/tools' },
    { icon: RotateCw, label: t('模拟连接失败', 'Simulate a timeout'), cmd: '/error' },
  ]
}
