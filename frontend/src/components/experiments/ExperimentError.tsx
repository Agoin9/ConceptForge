import { AlertTriangle } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import type { ExperimentErrorType } from '@/types'

const ERROR_TYPE_META: Record<ExperimentErrorType, { label: string; badgeClass: string }> = {
  param_error: {
    label: '参数非法',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  },
  index_error: {
    label: '下标越界',
    badgeClass: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400',
  },
  compute_error: {
    label: '计算错误',
    badgeClass: 'border-destructive/30 bg-destructive/10 text-destructive',
  },
  sandbox_error: {
    label: '逻辑受限',
    badgeClass: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400',
  },
  timeout_error: {
    label: '执行超时',
    badgeClass: 'border-destructive/30 bg-destructive/10 text-destructive',
  },
  engine_error: {
    label: '引擎异常',
    badgeClass: 'border-destructive/30 bg-destructive/10 text-destructive',
  },
}

interface ExperimentErrorProps {
  error: string | null
  errorType?: ExperimentErrorType | null
  errorStep?: string | null
}

/** 实验错误格式化展示：分类徽章 + 出错步骤 + 友好提示（不显示原始堆栈）。 */
export function ExperimentError({ error, errorType, errorStep }: ExperimentErrorProps) {
  if (!error) return null
  const meta = errorType ? ERROR_TYPE_META[errorType] : null
  return (
    <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {meta && <Badge variant="outline" className={meta.badgeClass}>{meta.label}</Badge>}
          {errorStep && <Badge variant="secondary">步骤 {errorStep}</Badge>}
        </div>
        <p className="text-sm leading-6 text-destructive">{error}</p>
      </div>
    </div>
  )
}
