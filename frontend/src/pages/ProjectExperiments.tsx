import { FlaskConical, Loader2, Play, ScanSearch } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'

import { getLatestAnalysis, listExperiments, triggerAnalysis } from '@/api/experiments'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { GenerationPanel } from '@/components/experiments/GenerationPanel'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useDocuments } from '@/hooks/useDocuments'
import type { AnalysisRun, ExperimentDetail, ExperimentSummary, PaperDocument, Project } from '@/types'
import { formatDate } from '@/utils/format'

const EXPERIMENT_TYPE_LABELS: Record<string, string> = {
  algorithm_model: '算法模型',
  math_simulation: '数学模拟',
  data_analysis: '数据分析',
  process_mechanism: '流程机制',
  experiment_plan: '实验方案',
}

/** 实验列表页 + 论文生成实验面板。 */
export default function ProjectExperimentsPage() {
  const { project } = useOutletContext<{ project: Project }>()
  const navigate = useNavigate()
  const { documents, loading: docsLoading } = useDocuments(project.id)

  const [experiments, setExperiments] = useState<ExperimentSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null)
  const [analysis, setAnalysis] = useState<AnalysisRun | null>(null)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)

  const refreshExperiments = useCallback(async () => {
    setError(null)
    try {
      setExperiments(await listExperiments(project.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [project.id])

  useEffect(() => {
    void refreshExperiments()
  }, [refreshExperiments])

  // 默认选中最新解析成功的文档
  useEffect(() => {
    if (selectedDocId !== null || docsLoading) return
    const successDoc = documents.find((doc) => doc.status === 'success')
    if (successDoc) setSelectedDocId(successDoc.id)
  }, [documents, docsLoading, selectedDocId])

  const selectedDocument: PaperDocument | null =
    documents.find((doc) => doc.id === selectedDocId) ?? null

  const loadAnalysis = useCallback(async (documentId: number) => {
    setAnalysisLoading(true)
    setAnalysisError(null)
    try {
      const run = await getLatestAnalysis(documentId)
      setAnalysis(run?.status === 'success' && run.report ? run : null)
      if (run && run.status !== 'success') {
        setAnalysisError(`分析状态：${run.status}${run.error_message ? `（${run.error_message}）` : ''}`)
      }
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : '分析加载失败')
    } finally {
      setAnalysisLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedDocId === null) return
    void loadAnalysis(selectedDocId)
  }, [selectedDocId, loadAnalysis])

  const handleTriggerAnalysis = async () => {
    if (selectedDocId === null) return
    setAnalysisError(null)
    setAnalysisLoading(true)
    try {
      await triggerAnalysis(selectedDocId)
      // 轮询直到分析进入终态（最长 90 秒）
      const start = Date.now()
      const timer = window.setInterval(() => {
        void getLatestAnalysis(selectedDocId)
          .then((run) => {
            const terminal = run && run.status !== 'pending' && run.status !== 'processing'
            if (terminal || Date.now() - start > 90000) {
              window.clearInterval(timer)
              if (terminal) {
                setAnalysis(run.status === 'success' && run.report ? run : null)
                if (run.status !== 'success') {
                  setAnalysisError(`分析失败：${run.error_message ?? '未知错误'}`)
                }
              } else {
                setAnalysisError('分析超时，请稍后在实验页刷新查看')
              }
              setAnalysisLoading(false)
            }
          })
          .catch((err: unknown) => {
            window.clearInterval(timer)
            setAnalysisLoading(false)
            setAnalysisError(err instanceof Error ? err.message : '轮询失败')
          })
      }, 3000)
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : '触发分析失败')
      setAnalysisLoading(false)
    }
  }

  const handleCreated = (experiment: ExperimentDetail) => {
    void refreshExperiments()
    navigate(`/projects/${project.id}/experiments/${experiment.id}`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="实验"
        description="从论文自动生成可交互实验，或运行已有实验（UES 通用实验描述规范驱动）"
      />

      {/* 生成面板 */}
      <div className="rounded-xl border bg-card p-4">
        <p className="mb-3 text-sm font-medium">从论文生成实验</p>
        {docsLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : documents.some((doc) => doc.status === 'success') ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedDocId ?? ''}
                onChange={(event) => setSelectedDocId(Number(event.target.value))}
                className="flex h-9 max-w-xs rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {documents
                  .filter((doc) => doc.status === 'success')
                  .map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.filename}
                    </option>
                  ))}
              </select>
              {analysisLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              {!analysisLoading && !analysis && (
                <Button size="sm" variant="outline" onClick={() => void handleTriggerAnalysis()}>
                  <ScanSearch className="h-3.5 w-3.5" />
                  {analysisError ? '重新分析' : '先做可行性分析'}
                </Button>
              )}
            </div>
            {analysisError && <p className="text-xs text-destructive">{analysisError}</p>}
            {selectedDocument && (
              <GenerationPanel
                document={selectedDocument}
                analysis={analysis?.report ?? null}
                onCreated={handleCreated}
              />
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            项目还没有解析成功的论文文档，请先在「论文文档」页上传并解析 PDF
          </p>
        )}
      </div>

      {/* 实验列表 */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-36 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refreshExperiments} />
      ) : experiments.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title="还没有实验"
          description="在上方从论文生成实验，生成后通过验证中心自动评定真实性等级"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {experiments.map((experiment) => (
            <Card key={experiment.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="line-clamp-1 text-base">{experiment.name}</CardTitle>
                  <Badge variant="secondary" className="shrink-0">
                    {EXPERIMENT_TYPE_LABELS[experiment.type] ?? experiment.type}
                  </Badge>
                </div>
                <CardDescription>
                  {experiment.status === 'verified' ? '已验证' : '草稿'} · {formatDate(experiment.created_at)}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between">
                <Badge
                  variant={experiment.status === 'verified' ? 'outline' : 'secondary'}
                  className={
                    experiment.status === 'verified'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : ''
                  }
                >
                  {experiment.status === 'verified' ? '已通过验证' : '待验证'}
                </Badge>
                <Button
                  size="sm"
                  onClick={() => navigate(`/projects/${project.id}/experiments/${experiment.id}`)}
                >
                  <Play className="h-3.5 w-3.5" />
                  运行实验
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
