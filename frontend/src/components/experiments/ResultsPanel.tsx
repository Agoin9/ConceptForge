import { ClipboardList, Sigma, TerminalSquare } from 'lucide-react'

import type { RunResult, UESDocument } from '@/types'
import { LevelBadge } from './LevelBadge'

interface ResultsPanelProps {
  ues: UESDocument
  result: RunResult | null
  verificationLevel: string | null
}

function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'
    const preview = value.slice(0, 6).map((v) => formatValue(v)).join(', ')
    return `[${preview}${value.length > 6 ? `, …（共 ${value.length} 项）` : ''}]`
  }
  if (typeof value === 'number') {
    if (Number.isFinite(value)) return Math.abs(value) >= 1000 ? value.toExponential(3) : String(Number(value.toFixed(6)))
    return String(value)
  }
  return String(value ?? '—')
}

/** 底部结果区：公式、实时参数、中间结果、执行日志、验证等级。 */
export function ResultsPanel({ ues, result, verificationLevel }: ResultsPanelProps) {
  return (
    <div className="grid gap-4 border-t p-4 lg:grid-cols-2 xl:grid-cols-5">
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Sigma className="h-3.5 w-3.5" />
          计算逻辑
        </p>
        <div className="max-h-40 space-y-1.5 overflow-y-auto">
          {ues.computation.map((step) => (
            <details key={step.id} className="rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs">
              <summary className="cursor-pointer font-medium">{step.name}</summary>
              <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-4 text-foreground/80">
                {step.logic}
              </pre>
            </details>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">实时参数</p>
        <div className="space-y-1">
          {ues.parameters.map((param) => (
            <div key={param.name} className="flex justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{param.name}</span>
              <span className="font-mono">{formatValue(result?.params[param.name] ?? param.default)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">中间计算结果</p>
        <div className="max-h-40 space-y-1 overflow-y-auto">
          {ues.state.map((stateVar) => (
            <div key={stateVar.name} className="flex justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{stateVar.name}</span>
              <span className="max-w-[60%] truncate font-mono">
                {formatValue(result?.state[stateVar.name] ?? stateVar.initial_value)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <TerminalSquare className="h-3.5 w-3.5" />
          执行日志
        </p>
        <div className="h-40 space-y-0.5 overflow-y-auto rounded-md bg-muted/40 p-2 font-mono text-[11px] leading-4">
          {result?.log.length ? (
            result.log.slice(-30).map((line, index) => <p key={index}>{line}</p>)
          ) : (
            <p className="text-muted-foreground">暂无日志</p>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <ClipboardList className="h-3.5 w-3.5" />
          验证等级
        </p>
        <LevelBadge level={verificationLevel} />
        <p className="text-xs leading-5 text-muted-foreground">
          {result?.error ? `执行错误：${result.error}` : '等级由验证中心按实际执行结果评定'}
        </p>
      </div>
    </div>
  )
}
