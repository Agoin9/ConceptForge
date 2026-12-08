import { FlaskConical, Lightbulb, Loader2, Sparkles, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { generateInsights, getLatestInsights } from '@/api/platform'
import { listProjects } from '@/api/projects'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { InsightRun, Project } from '@/types'

const POLL_INTERVAL_MS = 3000

/** AI 创新点探索：局限性（带依据）+ 改进假设（标注 AI 推断）+ 建议实验。 */
export default function InsightsPage() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState<number | null>(null)
  const [insight, setInsight] = useState<InsightRun | null>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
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
      setInsight(await getLatestInsights(projectId))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    }
  }, [projectId])

  useEffect(() => {
    setInsight(null)
    void refresh()
  }, [refresh])

  const isProcessing = insight?.status === 'processing'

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
      await generateInsights(projectId)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败')
    } finally {
      setStarting(false)
    }
  }

  const result = insight?.result ?? null

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI 创新点探索"
        description="分析论文局限性、提出可验证的改进假设与建议实验——全部基于真实提取数据，AI 推断明确标注"
        action={
          <div className="flex items-center gap-3">
            <select
              value={projectId ?? ''}
              onChange={(event) => setProjectId(Number(event.target.value))}
              className="flex h-9 w-full max-w-52 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <Button onClick={() => void handleGenerate()} disabled={starting || isProcessing || projectId === null}>
              {starting || isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {result ? '重新探索' : '开始探索'}
            </Button>
          </div>
        }
      />

      {isProcessing && (
        <div className="flex items-center gap-2 rounded-lg border bg-accent/50 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          AI 正在分析局限性并生成改进假设…
        </div>
      )}

      {insight?.status === 'failed' && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          探索失败：{insight.error_message}
        </p>
      )}

      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : !result ? (
        <EmptyState
          icon={Lightbulb}
          title="还没有探索结果"
          description="项目需要先提取概念（知识图谱页），点击「开始探索」生成创新点分析"
        />
      ) : (
        <>
          {insight?.method === 'fallback' && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
              {insight.error_message ?? 'DeepSeek 调用失败，已降级为模板'}
            </p>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {/* 局限性 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TriangleAlert className="h-4 w-4 text-amber-500" />
                  局限性分析
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(result.limitations ?? []).map((item, index) => (
                  <div key={index} className="rounded-md bg-accent/40 px-3 py-2 text-sm leading-6">
                    {item.statement}
                    {item.basis && (
                      <p className="mt-1 text-xs text-muted-foreground">依据：{item.basis}</p>
                    )}
                  </div>
                ))}
                {(result.limitations ?? []).length === 0 && (
                  <p className="text-sm text-muted-foreground">未发现明确局限性</p>
                )}
              </CardContent>
            </Card>

            {/* 改进假设 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lightbulb className="h-4 w-4 text-primary" />
                  改进假设
                  <Badge variant="outline" className="ml-auto border-amber-500/30 text-amber-600 dark:text-amber-400">
                    AI 推断
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(result.hypotheses ?? []).map((item, index) => (
                  <div key={index} className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm leading-6">
                    <p>{item.statement}</p>
                    {item.rationale && (
                      <p className="mt-1 text-xs text-muted-foreground">理由：{item.rationale}</p>
                    )}
                    {item.expected_effect && (
                      <p className="text-xs text-muted-foreground">预期：{item.expected_effect}</p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* 建议实验 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FlaskConical className="h-4 w-4 text-emerald-500" />
                  建议实验
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(result.suggested_experiments ?? []).map((item, index) => (
                  <div key={index} className="rounded-md bg-accent/40 px-3 py-2 text-sm leading-6">
                    <p className="font-medium">{item.title}</p>
                    {item.description && (
                      <p className="mt-0.5 text-muted-foreground">{item.description}</p>
                    )}
                    {item.param_changes && Object.keys(item.param_changes).length > 0 && (
                      <p className="mt-1 font-mono text-xs">
                        {Object.entries(item.param_changes)
                          .map(([key, value]) => `${key}=${String(value)}`)
                          .join(' · ')}
                      </p>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2 h-7 px-2 text-xs"
                      onClick={() => navigate('/generate')}
                    >
                      去生成实验
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
