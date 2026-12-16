import type { AgentEvent, Command, Message } from '../../shared/protocol'

export type AgentRequest = Extract<Command, { type: 'agent.run' }> & {
  history: Message[]
  approve: () => Promise<boolean>
}
export interface AgentProvider {
  id: string
  name: string
  run: (request: AgentRequest, signal: AbortSignal) => AsyncIterable<AgentEvent>
}
export const mock: AgentProvider = {
  id: 'mock',
  name: 'Offline Mock',
  async* run(req, signal) {
    const t = (zh: string, en: string) => (req.lang === 'zh' ? zh : en)
    const delay = (ms: number) =>
      new Promise<void>((resolve, reject) => {
        signal.throwIfAborted()
        let timer: ReturnType<typeof setTimeout>
        function stop() {
          clearTimeout(timer)
          reject(signal.reason)
        }
        timer = setTimeout(() => {
          signal.removeEventListener('abort', stop)
          resolve()
        }, ms)
        signal.addEventListener('abort', stop, { once: true })
      })
    yield {
      type: 'agent.reasoning.delta',
      value: t('模拟步骤：识别请求，选择演示场景。', 'Simulation: identify the request and select a demo.'),
    }
    await delay(350)
    const fail = /^\/error|异常|失败|simulate error/i.test(req.text)
    if (fail && !req.retry)
      throw new Error(t('模拟连接超时，请重试。', 'Simulated timeout. Try again.'))
    const edit = /^\/edit|修改|编辑|edit code/i.test(req.text)
    const inspect = edit || /^\/(?:analyze|tools)|分析|工具|analyze|tool call/i.test(req.text)
    let reply = t(
      '你好！这是离线 **Mock Agent**。输入 `/analyze` 查看示例项目，或用 `/edit` 体验修改审批。',
      'Hello from the offline **Mock Agent**. Try `/analyze` for a sample project or `/edit` for an approval demo.',
    )
    if (fail)
      reply = t('重试成功，模拟连接已恢复。', 'Retry succeeded. The simulated connection is back.')
    if (inspect) {
      if (req.mode === 'Agent') {
        for (const [name, args, value] of [
          ['Search', 'src/**/*.ts', 'src/index.ts'],
          ['Read', 'src/index.ts', 'console.log(\'Hello\')'],
        ]) {
          yield { type: 'agent.tool.start', name, args, approval: false }
          await delay(520)
          yield { type: 'agent.tool.result', value }
        }
      }
      reply = `${t('**示例项目** 的入口是 `src/index.ts`，启动时打印一条消息。', 'The **sample project** starts in `src/index.ts` and prints a greeting.')}\n\n\`\`\`ts\nconsole.log('Hello')\n\`\`\``
      if (edit && req.mode === 'Agent') {
        const decision = req.approve()
        yield {
          type: 'agent.tool.start',
          name: 'Edit',
          args: 'src/index.ts\n- console.log(\'Hello\')\n+ console.log(\'Hello Agent\')',
          approval: true,
        }
        const allowed = await decision
        yield {
          type: 'agent.tool.result',
          value: allowed ? t('模拟已应用', 'Simulated change applied') : t('已拒绝', 'Rejected'),
        }
        reply
          = (allowed ? t('模拟修改完成。', 'Simulated edit complete.') : t('已拒绝修改。', 'Edit rejected.'))
            + t('工作区文件未改变。', ' No files changed.')
      }
    }
    for (const value of reply.match(/[\s\S]{1,3}/gu) ?? []) {
      await delay(req.model === 'Mock Mini' ? 18 : 48)
      yield { type: 'agent.text.delta', value }
    }
  },
}
