import {
  AlertTriangle,
  CheckCircle2,
  GitCompareArrows,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'

import { generateComparison, getLatestComparison } from '@/api/platform'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ChartArea } from '@/components/experiments/ChartArea'
import { LevelBadge } from '@/components/experiments/LevelBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useDocuments } from '@/hooks/useDocuments'
import { useExperimentRunner } from '@/hooks/useExperimentRunner'
import type { ComparisonRun, Project } from '@/types'

const POLL_INTERVAL_MS = 3000

/** 跨论文方法对比实验工作台：统一指标基准，复用 UES 引擎与渲染组件。 */
export default function ProjectComparisonPage() {
  const { project } = useOutletContext<{ project: Project }>()
  const { documents, loading: docsLoading } = useDocuments(project.id)
  const [comparison, setComparison] = useState<ComparisonRun | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedDocs, setSelectedDocs] = useState<number[]>([])
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      setComparison(await getLatestComparison(project.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [project.id])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const isProcessing = comparison?.status === 'processing'

  useEffect(() => {
    if (!isProcessing) return
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isProcessing, refresh])

  const successDocs = documents.filter((doc) => doc.status === 'success')

  const toggleDoc = (docId: number) => {
    setSelectedDocs((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId].slice(0, 3),
    )
  }

  const handleGenerate = async () => {
    if (selectedDocs.length < 2) return
    setStarting(true)
    setError(null)
    try {
      await generateComparison(project.id, selectedDocs)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败')
    } finally {
      setStarting(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    )
  }

  // 已有对比实验 → 工作区
  if (comparison?.status === 'success' && comparison.experiment_id && comparison.alignment) {
    return (
      <ComparisonWorkspace
        comparison={comparison}
        onRegenerate={() => setComparison(null)}
      />
    )
  }

  // 生成中
  if (isProcessing) {
    return (
      <div className="space-y-6">
        <PageHeader title="对比实验" description="统一指标基准的跨论文方法对比" />
        <div className="flex items-center gap-2 rounded-lg border bg-accent/50 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          AI 正在对齐评价指标并生成统一基准对比实验（约 1-2 分钟）…
        </div>
      </div>
    )
  }

  // 失败
  if (comparison?.status === 'failed') {
    return (
      <div className="space-y-4">
        <PageHeader title="对比实验" description="统一指标基准的跨论文方法对比" />
        <ErrorState
          message={`生成失败：${comparison.error_message ?? '未知错误'}`}
          onRetry={() => setComparison(null)}
        />
      </div>
    )
  }

  // 选择论文
  return (
    <div className="space-y-6">
      <PageHeader
        title="对比实验"
        description="选择同一项目下 2-3 篇论文，AI 对齐评价指标后生成统一基准对比实验"
      />

      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {docsLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : successDocs.length < 2 ? (
        <EmptyState
          icon={GitCompareArrows}
          title="可对比论文不足"
          description="需要至少 2 篇解析成功的论文（当前项目仅 "
        />
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">选择参与对比的论文（已选 {selectedDocs.length}/3）</p>
            {successDocs.map((doc) => (
              <label
                key={doc.id}
                className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors ${
                  selectedDocs.includes(doc.id) ? 'border-primary bg-accent/50' : 'bg-card hover:bg-accent/40'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedDocs.includes(doc.id)}
                  onChange={() => toggleDoc(doc.id)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                <span className="truncate">{doc.filename}</span>
              </label>
            ))}
          </div>
          <Button onClick={() => void handleGenerate()} disabled={selectedDocs.length < 2 || starting}>
            {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            生成统一基准对比实验
          </Button>
        </div>
      )}
    </div>
  )
}

/** 对比工作区：左参数对照 + 中叠加曲线 + 右结论与依据。 */
function ComparisonWorkspace({
  comparison,
  onRegenerate,
}: {
  comparison: ComparisonRun
  onRegenerate: () => void
}) {
  const experimentId = comparison.experiment_id as number
  const runner = useExperimentRunner(experimentId)
  const { ues, result, verification, loading, busy, error, refresh, updateParam } = runner

  if (loading) return <Skeleton className="h-96 w-full" />
  if (error || !ues) {
    return <ErrorState message={error ?? '对比实验加载失败'} onRetry={refresh} />
  }

  const alignment = comparison.alignment
  const papers = alignment?.papers ?? []
  const paperBySlug = new Map(papers.map((p) => [p.slug, p]))

  // 按 slug 前缀分组参数
  const groups: { slug: string; name: string; params: typeof ues.parameters }[] = []
  for (const paper of papers) {
    const params = ues.parameters.filter((param) => param.name.startsWith(`${paper.slug}_`))
    if (params.length > 0) {
      groups.push({ slug: paper.slug, name: paper.name ?? paper.slug, params })
    }
  }
  const sharedParams = ues.parameters.filter(
    (param) => !papers.some((paper) => param.name.startsWith(`${paper.slug}_`)),
  )

  const metrics = Object.entries(result?.vars ?? {})
    .filter(([key, value]) => key.startsWith('metric_') && typeof value === 'number')
    .map(([key, value]) => ({ slug: key.replace('metric_', ''), value: value as number }))

  return (
    <div className="space-y-6">
      <PageHeader
        title={ues.metadata.name}
        description={`统一指标：${(alignment?.unified_metrics ?? []).join('、') || '—'}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <LevelBadge level={verification?.report?.authenticity_level ?? null} />
            <Button size="sm" variant="outline" onClick={() => void runner.reset()} disabled={busy}>
              <RotateCcw className="h-4 w-4" />
              重置
            </Button>
            <Button size="sm" onClick={() => void runner.run()} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              运行对比
            </Button>
            <Button size="sm" variant="ghost" onClick={onRegenerate}>
              重新生成
            </Button>
          </div>
        }
      />

      {/* 公平性校验标注 */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            统一条件（对比公平性保证）
          </p>
          <ul className="space-y-1 text-sm leading-6 text-muted-foreground">
            {(alignment?.unified_conditions ?? []).map((condition, index) => (
              <li key={index}>· {condition}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4" />
            固有差异（如实标注，不粉饰）
          </p>
          <ul className="space-y-1 text-sm leading-6 text-muted-foreground">
            {(alignment?.inherent_differences ?? []).map((difference, index) => (
              <li key={index}>· {difference}</li>
            ))}
          </ul>
        </div>
      </div>

      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {/* 三栏工作区 */}
      <div className="grid gap-4 lg:grid-cols-[300px_1fr_340px]">
        {/* 左：参数对照 */}
        <div className="rounded-xl border bg-card lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
          <p className="border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">
            参数对照（按论文分组）
          </p>
          <div className="space-y-4 p-4">
            {groups.map((group) => (
              <div key={group.slug} className="space-y-2">
                <p className="text-sm font-medium">{group.name}</p>
                {group.params.map((param) => {
                  const value = Number(result?.params[param.name] ?? param.default)
                  const step = param.step ?? 0.01
                  return (
                    <label key={param.name} className="block space-y-1">
                      <span className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{param.name.replace(`${group.slug}_`, '')}</span>
                        <span className="font-mono">{Number.isFinite(value) ? value.toPrecision(3) : '—'}</span>
                      </span>
                      <input
                        type="range"
                        min={param.min ?? 0}
                        max={param.max ?? 1}
                        step={step}
                        value={value}
                        onChange={(event) => updateParam(param.name, Number(event.target.value))}
                        className="h-2 w-full cursor-pointer accent-primary"
                      />
                    </label>
                  )
                })}
              </div>
            ))}
            {sharedParams.map((param) => (
              <label key={param.name} className="block space-y-1">
                <span className="flex justify-between text-xs">
                  <span className="text-muted-foreground">{param.name}（统一预算）</span>
                  <span className="font-mono">{String(result?.params[param.name] ?? param.default)}</span>
                </span>
                <input
                  type="range"
                  min={param.min ?? 0}
                  max={param.max ?? 10}
                  step={param.step ?? 1}
                  value={Number(result?.params[param.name] ?? param.default)}
                  onChange={(event) => updateParam(param.name, Number(event.target.value))}
                  className="h-2 w-full cursor-pointer accent-primary"
                />
              </label>
            ))}
          </div>
        </div>

        {/* 中：叠加曲线（复用 ChartArea 的多序列渲染） */}
        <div className="rounded-xl border bg-card">
          <p className="border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">
            统一坐标系叠加曲线（第 {result?.iteration ?? 0} 轮 · {result?.converged ? '已收敛' : '未收敛'}）
          </p>
          <ChartArea visualizations={ues.visualization} vars={(result?.vars ?? {}) as Record<string, unknown>} />
          {metrics.length > 0 && (
            <div className="border-t px-4 py-3">
              <p className="mb-2 text-xs font-medium text-muted-foreground">统一指标结果</p>
              <div className="grid grid-cols-2 gap-2">
                {metrics.map((metric) => (
                  <div key={metric.slug} className="rounded-md bg-accent/40 px-3 py-2 text-center">
                    <p className="text-xs text-muted-foreground">
                      {paperBySlug.get(metric.slug)?.name ?? metric.slug}
                    </p>
                    <p className="font-mono text-lg font-semibold">
                      {metric.value.toPrecision(4)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 右：对比结论 + 各自原文依据 */}
        <div className="rounded-xl border bg-card lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
          <p className="border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">
            对比结论与原文依据
          </p>
          <div className="space-y-5 p-4">
            {alignment?.fairness_note && (
              <p className="rounded-md bg-accent/40 px-3 py-2 text-sm leading-6">{alignment.fairness_note}</p>
            )}
            {papers.map((paper) => (
              <div key={paper.slug} className="space-y-2">
                <p className="text-sm font-medium">{paper.name ?? paper.slug}</p>
                {paper.method_summary && (
                  <p className="text-sm leading-6 text-muted-foreground">{paper.method_summary}</p>
                )}
                {paper.evidence.length > 0 && (
                  <div className="space-y-1.5">
                    {paper.evidence.map((evidence, index) => (
                      <blockquote
                        key={index}
                        className="rounded-md border-l-2 border-primary/40 bg-muted/40 px-3 py-2 text-xs leading-5"
                      >
                        {evidence.quote}
                        <span className="ml-2 text-muted-foreground">第 {evidence.page_num} 页</span>
                      </blockquote>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
