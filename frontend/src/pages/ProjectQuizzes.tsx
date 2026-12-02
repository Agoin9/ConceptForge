import { GraduationCap, Loader2, Play, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'

import { generateQuiz, listQuizzes } from '@/api/quizzes'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Project, QuizSummary } from '@/types'
import { formatDate } from '@/utils/format'

const POLL_INTERVAL_MS = 3000

/** 学习评测中心：测验列表 + 生成 + 进度入口。 */
export default function ProjectQuizzesPage() {
  const { project } = useOutletContext<{ project: Project }>()
  const navigate = useNavigate()
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      setQuizzes(await listQuizzes(project.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [project.id])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const hasProcessing = quizzes.some((quiz) => quiz.status === 'processing')

  useEffect(() => {
    if (!hasProcessing) return
    const timer = window.setInterval(() => void refresh(), POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [hasProcessing, refresh])

  const handleGenerate = async () => {
    setStarting(true)
    setError(null)
    try {
      await generateQuiz(project.id)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败')
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="学习评测"
        description="基于论文知识点与关联实验自动生成题目：单选、多选、判断、填空、参数预测"
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/quizzes/progress`)}>
              学习进度
            </Button>
            <Button onClick={() => void handleGenerate()} disabled={starting || hasProcessing}>
              {starting || hasProcessing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              生成测验
            </Button>
          </div>
        }
      />

      {hasProcessing && (
        <div className="flex items-center gap-2 rounded-lg border bg-accent/50 px-4 py-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          AI 正在生成题目，请稍候…
        </div>
      )}

      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-32 w-full" />
          ))}
        </div>
      ) : quizzes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="还没有测验"
          description="先在知识图谱页提取概念，然后点击「生成测验」自动出题"
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => (
            <Card key={quiz.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="line-clamp-1 text-base">{quiz.title}</CardTitle>
                  {quiz.status === 'success' ? (
                    <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      {quiz.question_count} 题
                    </Badge>
                  ) : quiz.status === 'failed' ? (
                    <Badge variant="destructive">失败</Badge>
                  ) : (
                    <Badge variant="secondary">生成中</Badge>
                  )}
                </div>
                <CardDescription>
                  {quiz.method === 'fallback' ? '降级生成' : 'AI 生成'} · {formatDate(quiz.created_at)}
                </CardDescription>
                {quiz.status === 'failed' && quiz.error_message && (
                  <p className="text-xs text-destructive">{quiz.error_message}</p>
                )}
              </CardHeader>
              <CardContent>
                <Button
                  size="sm"
                  disabled={quiz.status !== 'success'}
                  onClick={() => navigate(`/projects/${project.id}/quizzes/${quiz.id}`)}
                >
                  <Play className="h-3.5 w-3.5" />
                  开始答题
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        <Link
          to={`/projects/${project.id}/quizzes/progress`}
          className="underline-offset-4 hover:underline"
        >
          查看学习进度热力图与易错点 →
        </Link>
      </p>
    </div>
  )
}
