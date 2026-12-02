import { ArrowLeft, TrendingUp } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'

import { getQuizProgress } from '@/api/quizzes'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Project, QuizProgress as QuizProgressData } from '@/types'

/** 知识点掌握热力色：0（红）→ 1（绿） */
function masteryColor(mastery: number): string {
  if (mastery >= 0.8) return 'bg-emerald-500/80 text-white'
  if (mastery >= 0.6) return 'bg-emerald-400/60 text-emerald-950'
  if (mastery >= 0.4) return 'bg-amber-400/70 text-amber-950'
  if (mastery > 0) return 'bg-orange-400/70 text-orange-950'
  return 'bg-red-400/70 text-red-950'
}

/** 学习进度页：知识点热力图、易错点、待复习。 */
export default function QuizProgressPage() {
  const { project } = useOutletContext<{ project: Project }>()
  const [progress, setProgress] = useState<QuizProgressData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      setProgress(await getQuizProgress(project.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [project.id])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return (
    <div className="space-y-6">
      <PageHeader
        title="学习进度"
        description="各知识点掌握程度、易错点与待复习内容"
        action={
          <Link to={`/projects/${project.id}/quizzes`}>
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              返回测验
            </Button>
          </Link>
        }
      />

      {loading ? (
        <Skeleton className="h-96 w-full" />
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : !progress || progress.points.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="还没有学习数据"
          description="完成一次测验提交后，这里会展示各知识点的掌握情况"
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">总提交次数</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{progress.total_attempts}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">平均得分</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{progress.average_score}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">待复习知识点</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{progress.to_review.length}</p>
              </CardContent>
            </Card>
          </div>

          {/* 知识点掌握热力图 */}
          <div className="rounded-xl border bg-card p-4">
            <p className="mb-3 text-sm font-medium">知识点掌握热力图</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {progress.points.map((point) => (
                <div
                  key={point.concept_name}
                  className={`rounded-md px-3 py-2.5 ${masteryColor(point.mastery)}`}
                  title={`${point.concept_name}：正确 ${point.correct}/${point.attempts}`}
                >
                  <p className="truncate text-xs font-medium">{point.concept_name}</p>
                  <p className="text-lg font-bold">{Math.round(point.mastery * 100)}%</p>
                  <p className="text-[10px] opacity-80">
                    {point.correct}/{point.attempts} 次正确
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-3 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/80" /> ≥80%
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-400/70" /> 40-79%
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-red-400/70" /> &lt;40%
              </span>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">易错点</CardTitle>
                <CardDescription>掌握度低于 60% 的知识点</CardDescription>
              </CardHeader>
              <CardContent>
                {progress.weak_points.length === 0 ? (
                  <p className="text-sm text-muted-foreground">暂无易错点，保持住！</p>
                ) : (
                  <ul className="space-y-1.5 text-sm">
                    {progress.weak_points.map((point) => (
                      <li key={point.concept_name} className="flex justify-between gap-2">
                        <span>{point.concept_name}</span>
                        <span className="font-mono text-muted-foreground">
                          {Math.round(point.mastery * 100)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">待复习</CardTitle>
                <CardDescription>最近一次提交中出错的知识点</CardDescription>
              </CardHeader>
              <CardContent>
                {progress.to_review.length === 0 ? (
                  <p className="text-sm text-muted-foreground">全部掌握，无需复习</p>
                ) : (
                  <ul className="space-y-1.5 text-sm">
                    {progress.to_review.map((point) => (
                      <li key={point.concept_name} className="flex justify-between gap-2">
                        <span>{point.concept_name}</span>
                        <span className="font-mono text-muted-foreground">
                          {Math.round(point.mastery * 100)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
