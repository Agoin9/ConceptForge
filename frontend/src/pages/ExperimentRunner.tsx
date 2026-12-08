import {
  ArrowLeft,
  BookmarkPlus,
  Loader2,
  Pause,
  Pencil,
  Play,
  Save,
  StepForward,
  RotateCcw,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { listSpecVersions, rollbackSpec, saveRun } from '@/api/experiments'
import { ErrorState } from '@/components/common/ErrorState'
import { EmptyState } from '@/components/common/EmptyState'
import { ChartArea } from '@/components/experiments/ChartArea'
import { ConfigEditor } from '@/components/experiments/ConfigEditor'
import { ExperimentError } from '@/components/experiments/ExperimentError'
import { ExplanationPanel } from '@/components/experiments/ExplanationPanel'
import { LevelBadge } from '@/components/experiments/LevelBadge'
import { ParamControls } from '@/components/experiments/ParamControls'
import { ResultsPanel } from '@/components/experiments/ResultsPanel'
import { RunHistory } from '@/components/experiments/RunHistory'
import { Button } from '@/components/ui/button'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { useExperimentRunner } from '@/hooks/useExperimentRunner'
import type { SpecVersion } from '@/api/experiments'

/**
 * 通用实验渲染引擎：四区域布局（参数控制 | 可视化 | AI 讲解 | 结果），
 * 完全由 UES 配置驱动，无需单独写页面。
 */
export default function ExperimentRunnerPage() {
  const { experimentId, projectId } = useParams()
  const id = Number(experimentId)
  const runner = useExperimentRunner(Number.isInteger(id) && id > 0 ? id : 0)

  const { experiment, ues, result, verification, loading, busy, error, refresh } = runner

  const [noteOpen, setNoteOpen] = useState(false)
  const [note, setNote] = useState('')
  const [savingRun, setSavingRun] = useState(false)
  const [runRefreshKey, setRunRefreshKey] = useState(0)
  const [errorLocal, setErrorLocal] = useState<string | null>(null)

  // 配置编辑与版本管理
  const [configOpen, setConfigOpen] = useState(false)
  const [versions, setVersions] = useState<SpecVersion[]>([])
  const [rollbackTarget, setRollbackTarget] = useState<number | null>(null)

  const toast = useToast()

  const loadVersions = useCallback(async () => {
    try {
      setVersions(await listSpecVersions(id))
    } catch {
      setVersions([])
    }
  }, [id])

  useEffect(() => {
    if (id > 0) void loadVersions()
  }, [id, loadVersions])

  const handleRollback = async () => {
    if (rollbackTarget === null) return
    try {
      await rollbackSpec(id, rollbackTarget)
      toast.success(`已回退到版本 ${rollbackTarget}`)
      setRollbackTarget(null)
      void loadVersions()
      await runner.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '回退失败')
    }
  }

  const handleSaveRun = async () => {
    setSavingRun(true)
    setErrorLocal(null)
    try {
      await saveRun(id, note.trim())
      toast.success('实验记录已保存，可在下方历史记录中查看与对比')
      setNoteOpen(false)
      setNote('')
      setRunRefreshKey((n) => n + 1)
    } catch (err) {
      const message = err instanceof Error ? err.message : '保存失败'
      setErrorLocal(message)
      toast.error(message)
    } finally {
      setSavingRun(false)
    }
  }

  const handleSaveSpec = async () => {
    await runner.save()
    toast.success('当前参数已保存为新配置版本')
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-120 w-full" />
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
          <Button size="sm" variant="outline" onClick={() => void handleSaveSpec()} disabled={busy}>
            <Save className="h-4 w-4" />
            保存配置
          </Button>
          <Button size="sm" variant="outline" onClick={() => setNoteOpen(true)} disabled={busy}>
            <BookmarkPlus className="h-4 w-4" />
            保存实验
          </Button>
          <Button size="sm" variant="outline" onClick={() => setConfigOpen(true)} disabled={busy}>
            <Pencil className="h-4 w-4" />
            编辑配置
          </Button>
          {/* 版本切换下拉框 */}
          <select
            value=""
            onChange={(event) => {
              const version = Number(event.target.value)
              if (version > 0) setRollbackTarget(version)
            }}
            className="flex h-8 rounded-md border border-input bg-transparent px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            title="回退到历史版本"
          >
            <option value="">版本（回退）</option>
            {versions.map((version) => (
              <option key={version.version} value={version.version}>
                v{version.version} · {version.source === 'manual' ? '人工修改' : 'AI 生成'}
                {version.note ? ` · ${version.note.slice(0, 12)}` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Modal
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        title="保存实验记录"
        description="记录当前参数配置与运行结果，便于后续对比"
      >
        <div className="space-y-4">
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="备注（例如：lr=0.1 收敛曲线平滑）"
            maxLength={500}
            autoFocus
          />
          {errorLocal && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {errorLocal}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNoteOpen(false)}>
              取消
            </Button>
            <Button onClick={() => void handleSaveRun()} disabled={savingRun}>
              {savingRun && <Loader2 className="h-4 w-4 animate-spin" />}
              保存
            </Button>
          </div>
        </div>
      </Modal>

      {error && (
        <ExperimentError
          error={error}
          errorType={result?.error_type ?? null}
          errorStep={result?.error_step ?? null}
        />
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

      {/* 历史记录与对比 */}
      <RunHistory
        experimentId={experiment.id}
        onLoadConfig={runner.applyConfig}
        refreshKey={runRefreshKey}
      />

      {/* 配置编辑器 */}
      {configOpen && (
        <ConfigEditor
          open
          onClose={() => setConfigOpen(false)}
          experiment={experiment}
          onSaved={() => {
            void runner.refresh()
            void loadVersions()
          }}
        />
      )}

      {/* 版本回退确认 */}
      <ConfirmModal
        open={rollbackTarget !== null}
        onClose={() => setRollbackTarget(null)}
        title="回退版本"
        description={`确定回退到版本 ${rollbackTarget}？当前配置将保存为历史版本，回退后的配置会生成一个新版本。`}
        confirmText="确认回退"
        onConfirm={() => void handleRollback()}
      />
    </div>
  )
}
