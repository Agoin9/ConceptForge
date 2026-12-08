import { Link2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { listRecommendations } from '@/api/platform'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { RecommendPairInfo } from '@/types'

/** 文献关联推荐：基于平台内文档共享概念的关联度推荐（纯计算，不调用 LLM）。 */
export default function RecommendPage() {
  const [pairs, setPairs] = useState<RecommendPairInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listRecommendations()
      .then(setPairs)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : '加载失败'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="文献关联推荐"
        description="按「共享概念」计算平台内论文的关联度，全部基于真实提取结果，不引入外部文献库"
      />
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : pairs.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="暂无关联推荐"
          description="至少上传两篇论文并完成概念提取后，这里会按共享概念计算关联度"
        />
      ) : (
        <div className="space-y-3">
          {pairs.map((pair) => (
            <Card key={`${pair.doc_a_id}-${pair.doc_b_id}`}>
              <CardHeader className="pb-2">
                <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                  <Link
                    to={`/projects/${pair.doc_a_project ? pair.doc_a_id : ''}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {pair.doc_a_name}
                  </Link>
                  <span className="text-muted-foreground">⇄</span>
                  {pair.doc_b_name}
                  <Badge variant="outline" className="ml-auto shrink-0">
                    重叠度 {Math.round(pair.overlap_score * 100)}%
                  </Badge>
                </CardTitle>
                <CardDescription>
                  {pair.doc_a_project} · {pair.doc_b_project} · 共享 {pair.shared_concepts.length} 个概念
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {pair.shared_concepts.map((concept) => (
                  <Badge key={concept} variant="secondary">
                    {concept}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
