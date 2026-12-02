import {
  ArrowLeft,
  Loader2,
  Pause,
  Play,
  Save,
  StepForward,
  RotateCcw,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'

import { ErrorState } from '@/components/common/ErrorState'
import { EmptyState } from '@/components/common/EmptyState'
import { ChartArea } from '@/components/experiments/ChartArea'
import { ExplanationPanel } from '@/components/experiments/ExplanationPanel'
import { LevelBadge } from '@/components/experiments/LevelBadge'
import { ParamControls } from '@/components/experiments/ParamControls'
import { ResultsPanel } from '@/components/experiments/ResultsPanel'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useExperimentRunner } from '@/hooks/useExperimentRunner'

/**
 * 通用实验渲染引擎：四区域布局（参数控制 | 可视化 | AI 讲解 | 结果），
 * 完全由 UES 配置驱动，无需单独写页面。
 */
export default function ExperimentRunnerPage() {
  const { experimentId, projectId } = useParams()
  const id = Number(experimentId)
  const runner = useExperimentRunner(Number.isInteger(id) && id > 0 ? id : 0)

  const { experiment, ues, result, verification, loading, busy, error, refresh } = runner

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[480px] w-full" />
      </div>
    )
  }

  if (error || !experiment) {
    return (
      <div className="space-y-4">
        <ErrorState message={error ?? '实验不存在'} onRetry={refresh} />
        <Link to={`/projects/${projectId ?? ''}`} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          ← 返回项目
        </Link>
      </div>
    )
  }

  if (!ues) {
    return (
      <EmptyState
        title="实验没有可执行的 UES 配置"
        description="请先生成或导入 UES 配置"
        action={
          <Link to={`/projects/${experiment.project_id}/experiments`}>
            <Button variant="outline">返回实验列表</Button>
          </Link>
        }
      />
    )
  }

  const level = verification?.report?.authenticity_level ?? experiment.verification_level

  return (
    <div className="space-y-4">
      {/* 顶部：标题 + 控制按钮 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={`/projects/${experiment.project_id}/experiments`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border text-muted-foreground transition-colors hover:bg-accent"
            aria-label="返回实验列表"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight">{experiment.name}</h1>
              <LevelBadge level={level} />
            </div>
            <p className="text-xs text-muted-foreground">
              UES {ues.type} · 配置版本 v{experiment.spec_version ?? 1}
              {result && result.status !== 'idle' ? ` · 第 ${result.iteration} 轮` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void runner.step()} disabled={busy}>
            <StepForward className="h-4 w-4" />
            单步执行
          </Button>
          <Button size="sm" onClick={() => void runner.run()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            连续运行
          </Button>
          <Button size="sm" variant="outline" onClick={() => void runner.pause()} disabled={busy}>
            <Pause className="h-4 w-4" />
            暂停
          </Button>
          <Button size="sm" variant="outline" onClick={() => void runner.reset()} disabled={busy}>
            <RotateCcw className="h-4 w-4" />
            重置
          </Button>
          <Button size="sm" variant="outline" onClick={() => void runner.save()} disabled={busy}>
            <Save className="h-4 w-4" />
            保存
          </Button>
        </div>
      </div>

      {error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}

      {/* 三区域主体：参数控制 | 可视化 | AI 讲解 */}
      <div className="grid gap-4 lg:grid-cols-[260px_1fr_320px]">
        <div className="rounded-xl border bg-card lg:max-h-[calc(100vh-16rem)]">
          <p className="border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">
            参数控制区
          </p>
          <ParamControls
            ues={ues}
            params={(result?.params ?? {}) as Record<string, unknown>}
            onUpdate={runner.updateParam}
            onReset={() => void runner.reset()}
            onRun={() => void runner.run()}
            busy={busy}
          />
        </div>

        <div className="rounded-xl border bg-card">
          <p className="border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">
            可视化区
          </p>
          <ChartArea visualizations={ues.visualization} vars={(result?.vars ?? {}) as Record<string, unknown>} />
        </div>

        <div className="rounded-xl border bg-card lg:max-h-[calc(100vh-16rem)]">
          <p className="border-b px-4 py-2.5 text-xs font-medium text-muted-foreground">
            AI 讲解区
          </p>
          <ExplanationPanel ues={ues} result={result} />
        </div>
      </div>

      {/* 底部结果区 */}
      <div className="rounded-xl border bg-card">
        <ResultsPanel ues={ues} result={result} verificationLevel={level} />
      </div>
    </div>
  )
}
