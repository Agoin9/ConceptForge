import { BookOpen, BrainCircuit, Info } from 'lucide-react'

import type { RunResult, UESDocument } from '@/types'

interface ExplanationPanelProps {
  ues: UESDocument
  result: RunResult | null
}

/** 右侧 AI 讲解区：实验原理、当前状态解释、原文依据与假设。 */
export function ExplanationPanel({ ues, result }: ExplanationPanelProps) {
  const paramsText = Object.entries(result?.params ?? {})
    .map(([name, value]) => `${name}=${value}`)
    .join('，')

  const statusText = result
    ? result.status === 'idle'
      ? '尚未执行'
      : result.error
        ? `执行出错：${result.error}`
        : result.converged
          ? `已完成第 ${result.iteration} 轮并收敛`
          : `已执行 ${result.iteration} 轮（未收敛）`
    : '加载中…'

  return (
    <div className="space-y-5 overflow-y-auto p-4">
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <BrainCircuit className="h-3.5 w-3.5" />
          实验原理
        </p>
        <p className="text-sm leading-6">{ues.objective.statement}</p>
        {ues.metadata.description && (
          <p className="text-xs leading-5 text-muted-foreground">{ues.metadata.description}</p>
        )}
      </div>

      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Info className="h-3.5 w-3.5" />
          当前状态
        </p>
        <div className="rounded-md bg-accent/50 px-3 py-2 text-xs leading-5">
          {statusText}
          {result && result.status !== 'idle' && !result.error && paramsText && (
            <div className="mt-1 text-muted-foreground">参数：{paramsText}</div>
          )}
          {result?.loss_exploded && (
            <div className="mt-1 font-medium text-destructive">损失发散，请调低学习率</div>
          )}
        </div>
      </div>

      {ues.assumptions.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">简化假设与 AI 推断</p>
          <ul className="space-y-1.5">
            {ues.assumptions.map((assumption, index) => (
              <li key={index} className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-700 dark:text-amber-400">
                {assumption.statement}
              </li>
            ))}
          </ul>
        </div>
      )}

      {ues.evidence.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <BookOpen className="h-3.5 w-3.5" />
            原文依据（{ues.evidence.length}）
          </p>
          <ul className="space-y-1.5">
            {ues.evidence.slice(0, 6).map((evidence, index) => (
              <li key={index} className="rounded-md border bg-muted/40 px-3 py-2 text-xs leading-5">
                <blockquote className="line-clamp-3">{evidence.quote}</blockquote>
                <p className="mt-1 text-muted-foreground">
                  第 {evidence.page_num} 页{evidence.source ? ` · ${evidence.source}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
