import {
  ChevronLeft,
  ChevronRight,
  Download,
  FlaskConical,
  Loader2,
  Quote,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'

import { exportPresentation, generatePresentation, getLatestPresentation } from '@/api/presentations'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ExperimentEmbed } from '@/components/presentation/ExperimentEmbed'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import type { PresentationRun, Project } from '@/types'

const POLL_INTERVAL_MS = 3000

/** 组会讲解中心：演示模式（大字体、简洁布局、按步骤切换、内嵌实验、导出）。 */
export default function ProjectPresentationPage() {
  const { project } = useOutletContext<{ project: Project }>()
  const [presentation, setPresentation] = useState<PresentationRun | null>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [stepIndex, setStepIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      setPresentation(await getLatestPresentation(project.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [project.id])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const isProcessing = presentation?.status === 'processing'

  useEffect(() => {
    if (!isProcessing) return
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isProcessing, refresh])

  const handleGenerate = async () => {
    setStarting(true)
    setError(null)
    try {
      await generatePresentation(project.id)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败')
    } finally {
      setStarting(false)
    }
  }

  const toast = useToast()

  const handleExport = async () => {
    setExporting(true)
    try {
      await exportPresentation(project.id)
      toast.success('讲解材料已导出为 Markdown')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  const script = presentation?.script ?? null
  const sections = script?.sections ?? []
  const section = sections[stepIndex]

  return (
    <div className="space-y-6 text-lg">
      <PageHeader
        title="组会讲解"
        description="演示模式：大字体、按步骤讲解、内嵌交互实验、一键导出 Markdown"
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => void handleExport()} disabled={!script || exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              导出讲解材料
            </Button>
            <Button onClick={() => void handleGenerate()} disabled={starting || isProcessing}>
              {starting || isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {script ? '重新生成' : '生成讲解脚本'}
            </Button>
          </div>
        }
      />

      {isProcessing && (
        <div className="flex items-center gap-2 rounded-lg border bg-accent/50 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          AI 正在生成讲解脚本，请稍候…
        </div>
      )}

      {presentation?.status === 'failed' && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          生成失败：{presentation.error_message}
        </p>
      )}

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : !script || sections.length === 0 ? (
        <EmptyState
          title="还没有讲解脚本"
          description="点击「生成讲解脚本」，自动生成八段式组会讲解与讨论问题"
        />
      ) : (
        <>
          {/* 步骤导航（演示模式：大号可点击步骤条） */}
          <div className="flex flex-wrap gap-2">
            {sections.map((item, index) => (
              <button
                key={item.id}
                onClick={() => setStepIndex(index)}
                className={cn(
                  'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                  index === stepIndex
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent',
                )}
              >
                {index + 1}. {item.title}
              </button>
            ))}
          </div>

          {/* 当前章节内容 */}
          {section && (
            <div className="rounded-xl border bg-card p-8">
              <div className="space-y-4">
                <h2 className="text-3xl font-bold tracking-tight">{section.title}</h2>
                <div className="whitespace-pre-wrap text-xl leading-relaxed text-foreground/90">
                  {section.content}
                </div>
              </div>

              {section.evidence.length > 0 && (
                <div className="mt-6 space-y-2">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                    <Quote className="h-4 w-4" />
                    原文依据
                  </p>
                  {section.evidence.map((evidence, index) => (
                    <blockquote
                      key={index}
                      className="border-l-4 border-primary/40 bg-muted/40 px-4 py-2 text-base leading-7"
                    >
                      {evidence.quote}
                      <span className="ml-2 text-sm text-muted-foreground">
                        —— 第 {evidence.page_num ?? '?'} 页{evidence.source ? ` · ${evidence.source}` : ''}
                      </span>
                    </blockquote>
                  ))}
                </div>
              )}

              {section.experiment_id && (
                <div className="mt-6">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                    <FlaskConical className="h-4 w-4" />
                    交互实验演示（可直接操作）
                  </p>
                  <ExperimentEmbed experimentId={section.experiment_id} />
                </div>
              )}

              <div className="mt-8 flex items-center justify-between border-t pt-4">
                <Button
                  size="lg"
                  variant="outline"
                  disabled={stepIndex === 0}
                  onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
                >
                  <ChevronLeft className="h-5 w-5" />
                  上一节
                </Button>
                <span className="text-sm text-muted-foreground">
                  {stepIndex + 1} / {sections.length}
                </span>
                <Button
                  size="lg"
                  disabled={stepIndex === sections.length - 1}
                  onClick={() => setStepIndex((index) => Math.min(sections.length - 1, index + 1))}
                >
                  下一节
                  <ChevronRight className="h-5 w-5" />
                </Button>
              </div>
            </div>
          )}

          {/* 讨论问题 */}
          {script.discussion.length > 0 && (
            <div className="rounded-xl border bg-card p-6">
              <p className="mb-3 text-xl font-semibold">讨论问题</p>
              <ul className="space-y-2">
                {script.discussion.map((item, index) => (
                  <li key={index} className="flex items-start gap-2 text-base leading-7">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>
                      {item.category && <Badge variant="secondary" className="mr-2">{item.category}</Badge>}
                      {item.question}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            <Link to={`/projects/${project.id}`} className="underline-offset-4 hover:underline">
              退出演示模式，返回项目 →
            </Link>{' '}
            · 演示模式适配投屏：字体已放大
            {script.title ? '' : ''}
          </p>
        </>
      )}
    </div>
  )
}
