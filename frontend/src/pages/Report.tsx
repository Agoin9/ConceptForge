import { Download, FileText, Loader2, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { exportReport, generateReport, getLatestReport } from '@/api/platform'
import { listProjects } from '@/api/projects'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import type { Project, ReportRun } from '@/types'

const POLL_INTERVAL_MS = 3000

/** 科研报告：基于真实实验记录生成可追溯报告。 */
export default function ReportPage() {
  const toast = useToast()
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState<number | null>(null)
  const [report, setReport] = useState<ReportRun | null>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listProjects({ page: 1, page_size: 100 })
      .then((data) => {
        setProjects(data.items)
        if (data.items.length > 0) setProjectId(data.items[0].id)
      })
      .finally(() => setLoading(false))
  }, [])

  const refresh = useCallback(async () => {
    if (projectId === null) return
    setError(null)
    try {
      setReport(await getLatestReport(projectId))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    }
  }, [projectId])

  useEffect(() => {
    setReport(null)
    void refresh()
  }, [refresh])

  const isProcessing = report?.status === 'processing'

  useEffect(() => {
    if (!isProcessing) return
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isProcessing, refresh])

  const handleGenerate = async () => {
    if (projectId === null) return
    setStarting(true)
    setError(null)
    try {
      await generateReport(projectId)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败')
    } finally {
      setStarting(false)
    }
  }

  const handleExport = async () => {
    if (projectId === null) return
    setExporting(true)
    try {
      await exportReport(projectId)
      toast.success('科研报告已导出为 Markdown')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  const data = report?.report ?? null

  return (
    <div className="space-y-6">
      <PageHeader
        title="科研报告"
        description="基于真实实验记录生成可追溯报告：参数、结果、验证等级与原文依据，杜绝编造"
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => void handleExport()} disabled={!data || exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              导出 Markdown
            </Button>
            <Button onClick={() => void handleGenerate()} disabled={starting || isProcessing || projectId === null}>
              {starting || isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {data ? '重新生成' : '生成报告'}
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-2">
        <p className="text-sm text-muted-foreground">选择项目：</p>
        <select
          value={projectId ?? ''}
          onChange={(event) => setProjectId(Number(event.target.value))}
          className="flex h-9 w-full max-w-xs rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>

      {isProcessing && (
        <div className="flex items-center gap-2 rounded-lg border bg-accent/50 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          正在基于真实实验记录生成报告…
        </div>
      )}

      {report?.status === 'failed' && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          生成失败：{report.error_message}
        </p>
      )}

      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : !data ? (
        <EmptyState
          icon={FileText}
          title="还没有科研报告"
          description="项目需要先有实验运行记录（在交互式实验中保存），报告将基于真实数据生成"
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-6">
            <h2 className="text-xl font-semibold">{data.title ?? '科研报告'}</h2>
            {report?.method === 'fallback' && (
              <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                降级生成（模板叙述）：{report.error_message}
              </p>
            )}
            <p className="mt-3 text-sm leading-7">{data.summary}</p>
          </div>

          {(data.records?.length ?? 0) > 0 && (
            <div className="rounded-xl border bg-card p-6">
              <p className="mb-3 text-sm font-medium">运行记录（真实数据）</p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-1 pr-2 font-medium">备注</th>
                    <th className="py-1 pr-2 font-medium">迭代</th>
                    <th className="py-1 pr-2 font-medium">收敛</th>
                    <th className="py-1 pr-2 font-medium">发散</th>
                    <th className="py-1 font-medium">参数</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.records ?? []).map((record, index) => (
                    <tr key={index} className="border-b last:border-0">
                      <td className="py-1 pr-2">{String(record.note ?? '')}</td>
                      <td className="py-1 pr-2 font-mono">{String(record.iteration ?? '—')}</td>
                      <td className="py-1 pr-2">{record.converged ? '✅' : '—'}</td>
                      <td className="py-1 pr-2">{record.loss_exploded ? '⚠️' : '—'}</td>
                      <td className="py-1 font-mono">{JSON.stringify(record.params ?? {})}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(data.conclusions?.length ?? 0) > 0 && (
            <div className="rounded-xl border bg-card p-6">
              <p className="mb-2 text-sm font-medium">结论</p>
              <ul className="list-inside list-disc space-y-1 text-sm leading-6">
                {data.conclusions?.map((conclusion, index) => (
                  <li key={index}>{conclusion}</li>
                ))}
              </ul>
            </div>
          )}

          {(data.evidence?.length ?? 0) > 0 && (
            <div className="rounded-xl border bg-card p-6">
              <p className="mb-2 text-sm font-medium">原文依据</p>
              {data.evidence?.slice(0, 6).map((evidence, index) => (
                <blockquote
                  key={index}
                  className="mt-2 border-l-2 border-primary/40 bg-muted/40 px-3 py-2 text-sm leading-6"
                >
                  {evidence.quote}
                  <span className="ml-2 text-xs text-muted-foreground">
                    第 {evidence.page_num ?? '?'} 页
                  </span>
                </blockquote>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
