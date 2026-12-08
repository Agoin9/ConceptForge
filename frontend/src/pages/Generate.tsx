import { Loader2, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { getLatestAnalysis } from '@/api/experiments'
import { listLibraryDocuments } from '@/api/platform'
import { GenerationPanel } from '@/components/experiments/GenerationPanel'
import { PageHeader } from '@/components/common/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import type { AnalysisRun, ExperimentDetail, FeasibilityReport, PaperDocument } from '@/types'

/** 实验生成（全局向导）：跨项目选文档 → 可行性分析 → 生成 → 确认创建。 */
export default function GeneratePage() {
  const navigate = useNavigate()
  const [documents, setDocuments] = useState<PaperDocument[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [analysis, setAnalysis] = useState<FeasibilityReport | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    listLibraryDocuments()
      .then((docs) => {
        // 知识库条目 → 生成面板所需的 PaperDocument 形状（补齐缺失字段）
        const success = docs
          .filter((doc) => doc.status === 'success')
          .map((doc) => ({
            id: doc.id,
            project_id: doc.project_id,
            filename: doc.filename,
            file_path: '',
            status: doc.status as PaperDocument['status'],
            error_message: null,
            created_at: doc.created_at,
          }))
        setDocuments(success)
        if (success.length > 0) setSelectedId(success[0].id)
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (selectedId === null) return
    setAnalysis(null)
    getLatestAnalysis(selectedId)
      .then((run: AnalysisRun | null) => {
        if (run?.status === 'success' && run.report) setAnalysis(run.report)
      })
      .catch(() => setAnalysis(null))
  }, [selectedId])

  const selected = documents.find((doc) => doc.id === selectedId) ?? null

  const handleCreated = (experiment: ExperimentDetail) => {
    navigate(`/projects/${experiment.project_id}/experiments/${experiment.id}`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="实验生成"
        description="选择论文 → 可行性分析 → AI 生成 UES 实验 → 确认参数 → 创建（全局入口，跨项目选择）"
      />

      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          还没有解析成功的论文文档 —— 请先在「AI 论文解析」页上传论文
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-4">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
              <Sparkles className="h-4 w-4" />
              选择论文文档
            </p>
            <select
              value={selectedId ?? ''}
              onChange={(event) => setSelectedId(Number(event.target.value))}
              className="flex h-9 w-full max-w-md rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.filename}（项目 #{doc.project_id}）
                </option>
              ))}
            </select>
          </div>

          {selected && (
            <div className="rounded-xl border bg-card p-4">
              <GenerationPanel
                document={selected}
                analysis={analysis}
                onCreated={handleCreated}
              />
            </div>
          )}
        </div>
      )}

      {loading && <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />}
    </div>
  )
}
