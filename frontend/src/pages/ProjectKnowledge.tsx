import { AlertTriangle, Loader2, Network, Sparkles } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useOutletContext } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ConceptDetail } from '@/components/knowledge/ConceptDetail'
import { KnowledgeGraph } from '@/components/knowledge/KnowledgeGraph'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useKnowledge } from '@/hooks/useKnowledge'
import type { Concept, Project } from '@/types'

/** 知识图谱页：概念提取触发、ECharts 关系图与概念详情。 */
export default function ProjectKnowledgePage() {
  const { project } = useOutletContext<{ project: Project }>()
  const { extraction, concepts, relations, loading, error, extracting, extract, refresh } =
    useKnowledge(project.id)
  const [selected, setSelected] = useState<Concept | null>(null)

  const isProcessing =
    extraction?.status === 'pending' || extraction?.status === 'processing'

  const handleSelect = useCallback((concept: Concept | null) => {
    setSelected(concept)
  }, [])

  const handleExtract = () => {
    setSelected(null)
    void extract()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="知识图谱"
        description={`项目「${project.name}」的概念提取与关系图谱，AI 提取内容均标注原文依据`}
        action={
          <Button onClick={handleExtract} disabled={extracting || isProcessing}>
            {extracting || isProcessing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {concepts.length > 0 ? '重新提取' : '提取概念'}
          </Button>
        }
      />

      {isProcessing && (
        <div className="flex items-center gap-2 rounded-lg border bg-accent/50 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          AI 正在提取概念与关系（通常需要数十秒），请稍候…
        </div>
      )}

      {!isProcessing && extraction?.status === 'failed' && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          提取失败：{extraction.error_message ?? '未知错误'}
        </div>
      )}

      {!isProcessing &&
        extraction?.status === 'success' &&
        extraction.method === 'fallback' && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{extraction.error_message ?? 'DeepSeek 调用失败，已降级为规则提取'}</span>
          </div>
        )}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-[520px] w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : concepts.length === 0 ? (
        <EmptyState
          icon={Network}
          title="还没有知识图谱"
          description={
            extraction?.status === 'failed'
              ? `上次提取失败：${extraction.error_message ?? '未知错误'}`
              : '点击「提取概念」，AI 将从论文方法章节提取核心问题、关键概念、数学公式、算法步骤、关键参数与输入输出'
          }
          action={
            <Button onClick={handleExtract} disabled={isProcessing}>
              <Sparkles className="h-4 w-4" />
              提取概念
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <KnowledgeGraph concepts={concepts} relations={relations} onSelect={handleSelect} />
          <div className="rounded-xl border bg-card p-5">
            {selected ? (
              <ConceptDetail concept={selected} relations={relations} />
            ) : (
              <p className="text-sm text-muted-foreground">
                点击图谱中的节点，查看概念详情与原文依据
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
