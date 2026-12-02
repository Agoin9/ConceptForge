import { AlertTriangle, Check, Loader2, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { confirmExperiment, generateExperiment, getLatestGeneration } from '@/api/experiments'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ExperimentDetail, FeasibilityReport, GenerationRun, PaperDocument } from '@/types'

const POLL_INTERVAL_MS = 3000

interface GenerationPanelProps {
  document: PaperDocument
  analysis: FeasibilityReport | null
  onCreated: (experiment: ExperimentDetail) => void
}

/** 实验生成面板：可行性分析 → 生成进度 → 结果概览 → 参数修改 → 确认创建。 */
export function GenerationPanel({ document, analysis, onCreated }: GenerationPanelProps) {
  const [generation, setGeneration] = useState<GenerationRun | null>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 可编辑参数：{name: {default, min, max}}
  const [edits, setEdits] = useState<Record<string, { default: string; min: string; max: string }>>({})

  const refresh = useCallback(async () => {
    try {
      setGeneration(await getLatestGeneration(document.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [document.id])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const isProcessing = generation?.status === 'pending' || generation?.status === 'processing'

  useEffect(() => {
    if (!isProcessing) return
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isProcessing, refresh])

  // 生成成功后初始化可编辑参数
  useEffect(() => {
    const uesDoc = generation?.status === 'success' ? generation.ues : null
    if (!uesDoc) return
    setEdits((prev) => {
      if (Object.keys(prev).length > 0) return prev
      const next: typeof edits = {}
      for (const param of uesDoc.parameters) {
        next[param.name] = {
          default: String(param.default ?? ''),
          min: param.min != null ? String(param.min) : '',
          max: param.max != null ? String(param.max) : '',
        }
      }
      return next
    })
  }, [generation])

  const handleGenerate = async () => {
    setStarting(true)
    setError(null)
    try {
      await generateExperiment(document.id)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败')
    } finally {
      setStarting(false)
    }
  }

  const handleConfirm = async () => {
    if (!generation?.ues) return
    setConfirming(true)
    setError(null)
    try {
      // 应用用户修改的参数范围
      const ues = structuredClone(generation.ues)
      for (const param of ues.parameters) {
        const edit = edits[param.name]
        if (!edit) continue
        const defaultValue = param.param_type === 'int' ? parseInt(edit.default, 10) : parseFloat(edit.default)
        if (Number.isFinite(defaultValue)) param.default = defaultValue
        const minValue = parseFloat(edit.min)
        const maxValue = parseFloat(edit.max)
        if (edit.min !== '' && Number.isFinite(minValue)) param.min = minValue
        if (edit.max !== '' && Number.isFinite(maxValue)) param.max = maxValue
      }
      const created = await confirmExperiment(document.id, ues)
      onCreated(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败')
    } finally {
      setConfirming(false)
    }
  }

  const analysisPart = analysis && (
    <div className="rounded-lg border bg-accent/40 px-3 py-2 text-xs leading-5">
      <p>
        <span className="font-medium">可行性分析</span>
        <span className="ml-2 font-mono">{analysis.feasibility_score} 分</span>
        <span className="ml-2 text-muted-foreground">{analysis.experiment_type}</span>
        {analysis.simplified && (
          <span className="ml-2 inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-3 w-3" />
            建议简化实验
          </span>
        )}
      </p>
      <p className="mt-1 text-muted-foreground">{analysis.summary}</p>
    </div>
  )

  if (loading) return <div className="text-sm text-muted-foreground">加载生成状态…</div>

  if (!generation) {
    return (
      <div className="space-y-3">
        {analysisPart}
        <Button onClick={() => void handleGenerate()} disabled={starting}>
          {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          生成实验
        </Button>
      </div>
    )
  }

  if (isProcessing) {
    return (
      <div className="flex items-center gap-2 rounded-lg border bg-accent/40 px-4 py-3 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        AI 正在设计实验方案并生成 UES 配置（约 1-2 分钟），请稍候…
      </div>
    )
  }

  if (generation.status === 'failed') {
    return (
      <div className="space-y-3">
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          生成失败：{generation.error_message ?? '未知错误'}
        </p>
        <Button onClick={() => void handleGenerate()} disabled={starting}>
          <Sparkles className="h-4 w-4" />
          重新生成
        </Button>
      </div>
    )
  }

  const ues = generation.ues
  if (!ues) return null

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-accent/40 px-3 py-2 text-xs leading-5">
        <p>
          <span className="font-medium">生成完成</span>
          <span className="ml-2 inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <Check className="h-3 w-3" />
            已通过 UES Schema 校验
          </span>
          {generation.method === 'fallback' && (
            <span className="ml-2 inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3 w-3" />
              降级生成
            </span>
          )}
        </p>
        <p className="mt-1">
          {ues.metadata.name} · {ues.type} · {ues.parameters.length} 个参数 ·{' '}
          {ues.computation.length} 个计算步骤 · {ues.evidence.length} 条原文依据
        </p>
        {generation.error_message && (
          <p className="mt-1 text-amber-600 dark:text-amber-400">{generation.error_message}</p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          参数确认（可修改默认值与范围）
        </p>
        <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border p-3">
          {ues.parameters.map((param) => {
            const edit = edits[param.name] ?? { default: String(param.default ?? ''), min: param.min != null ? String(param.min) : '', max: param.max != null ? String(param.max) : '' }
            return (
              <div key={param.name} className="grid grid-cols-[1fr_repeat(3,72px)] items-center gap-2 text-xs">
                <span className="truncate font-medium">{param.name}</span>
                <Input
                  title="默认值"
                  value={edit.default}
                  onChange={(e) => setEdits((p) => ({ ...p, [param.name]: { ...edit, default: e.target.value } }))}
                />
                <Input
                  title="最小值"
                  placeholder="min"
                  value={edit.min}
                  onChange={(e) => setEdits((p) => ({ ...p, [param.name]: { ...edit, min: e.target.value } }))}
                />
                <Input
                  title="最大值"
                  placeholder="max"
                  value={edit.max}
                  onChange={(e) => setEdits((p) => ({ ...p, [param.name]: { ...edit, max: e.target.value } }))}
                />
              </div>
            )
          })}
        </div>
      </div>

      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <Button onClick={() => void handleConfirm()} disabled={confirming}>
        {confirming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        确认创建实验
      </Button>
    </div>
  )
}
