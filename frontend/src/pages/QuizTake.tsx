import { ArrowLeft, BookOpen, CheckCircle2, FlaskConical, Loader2, Send, XCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { getQuiz, submitQuiz } from '@/api/quizzes'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { Project, QuizDetail, QuizQuestion, QuizSubmitResult } from '@/types'
import { useOutletContext } from 'react-router-dom'

const TYPE_LABELS: Record<string, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  param_prediction: '参数预测题',
}

/** 在线答题页：逐题作答 → 提交 → 结果与错因诊断。 */
export default function QuizTakePage() {
  const { project } = useOutletContext<{ project: Project }>()
  const { quizId } = useParams()
  const id = Number(quizId)
  const navigate = useNavigate()
  const [quiz, setQuiz] = useState<QuizDetail | null>(null)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [result, setResult] = useState<QuizSubmitResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!Number.isInteger(id) || id <= 0) return
    setError(null)
    try {
      setQuiz(await getQuiz(project.id, id))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [project.id, id])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const handleSubmit = async () => {
    setSubmitting(true)
    setError(null)
    try {
      setResult(await submitQuiz(project.id, id, answers))
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Skeleton className="h-96 w-full" />
  if (error && !quiz) return <ErrorState message={error} onRetry={refresh} />
  if (!quiz) return <ErrorState message="测验不存在" />

  if (result) {
    const resultMap = new Map(result.questions.map((q) => [q.question_id, q]))
    return (
      <div className="space-y-6">
        <PageHeader
          title="答题结果"
          description={`得分 ${result.score}（${result.correct_count}/${result.total}）`}
          action={
            <Link to={`/projects/${project.id}/quizzes`}>
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" />
                返回测验列表
              </Button>
            </Link>
          }
        />

        {result.diagnoses.length > 0 && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="mb-2 text-sm font-medium">错因诊断</p>
            <div className="space-y-2">
              {result.diagnoses.map((diagnosis) => (
                <div key={diagnosis.question_id} className="flex flex-wrap items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
                  <Badge variant="destructive">{diagnosis.error_type_label}</Badge>
                  <span className="text-muted-foreground">
                    第 {quiz.questions.findIndex((q) => q.id === diagnosis.question_id) + 1} 题
                    {diagnosis.concept_name ? ` · ${diagnosis.concept_name}` : ''}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {diagnosis.recommendation}
                  </span>
                  {diagnosis.recommended_experiment_id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        navigate(
                          `/projects/${project.id}/experiments/${diagnosis.recommended_experiment_id}`,
                        )
                      }
                    >
                      <FlaskConical className="h-3.5 w-3.5" />
                      去实验
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          {quiz.questions.map((question, index) => {
            const item = resultMap.get(question.id)
            return (
              <div key={question.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start gap-2">
                  {item?.correct ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {index + 1}. {question.content}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      你的答案：{renderAnswer(item?.user_answer)} · 标准答案：{renderAnswer(question.answer)}
                    </p>
                    {question.explanation && (
                      <p className="mt-2 rounded-md bg-accent/40 px-3 py-2 text-xs leading-5">
                        <span className="font-medium">解析：</span>
                        {question.explanation}
                      </p>
                    )}
                    {question.source_quote && (
                      <p className="mt-2 flex items-start gap-1 text-xs text-muted-foreground">
                        <BookOpen className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>
                          原文依据（第 {question.page_num} 页）：{question.source_quote}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={quiz.title}
        description={`共 ${quiz.questions.length} 题 · ${quiz.method === 'fallback' ? '降级生成' : 'AI 生成'}`}
        action={
          <Link to={`/projects/${project.id}/quizzes`}>
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" />
              返回
            </Button>
          </Link>
        }
      />

      <div className="space-y-4">
        {quiz.questions.map((question, index) => (
          <QuestionCard
            key={question.id}
            index={index}
            question={question}
            value={answers[String(question.id)]}
            onChange={(value) => setAnswers((prev) => ({ ...prev, [String(question.id)]: value }))}
          />
        ))}
      </div>

      {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <div className="flex justify-end">
        <Button onClick={() => void handleSubmit()} disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          提交并评分
        </Button>
      </div>
    </div>
  )
}

function renderAnswer(value: unknown): string {
  if (Array.isArray(value)) return value.length ? value.join('、') : '（未作答）'
  return value == null || value === '' ? '（未作答）' : String(value)
}

function QuestionCard({
  index,
  question,
  value,
  onChange,
}: {
  index: number
  question: QuizQuestion
  value: unknown
  onChange: (value: unknown) => void
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-2">
        <Badge variant="secondary" className="mt-0.5 shrink-0">
          {TYPE_LABELS[question.question_type] ?? question.question_type}
        </Badge>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-medium">
            {index + 1}. {question.content}
          </p>
          {question.concept_name && (
            <p className="text-xs text-muted-foreground">知识点：{question.concept_name}</p>
          )}

          {question.question_type === 'single_choice' && question.options && (
            <div className="space-y-1.5">
              {question.options.map((option) => {
                const letter = option.split('.')[0] ?? option
                return (
                  <label
                    key={option}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                      value === letter ? 'border-primary bg-accent/50' : 'hover:bg-accent/40',
                    )}
                  >
                    <input
                      type="radio"
                      className="accent-primary"
                      checked={value === letter}
                      onChange={() => onChange(letter)}
                    />
                    {option}
                  </label>
                )
              })}
            </div>
          )}

          {question.question_type === 'multiple_choice' && question.options && (
            <div className="space-y-1.5">
              {question.options.map((option) => {
                const letter = option.split('.')[0] ?? option
                const selected = Array.isArray(value) ? value.includes(letter) : false
                return (
                  <label
                    key={option}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors',
                      selected ? 'border-primary bg-accent/50' : 'hover:bg-accent/40',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="accent-primary"
                      checked={selected}
                      onChange={() => {
                        const current = Array.isArray(value) ? value : []
                        onChange(selected ? current.filter((v) => v !== letter) : [...current, letter])
                      }}
                    />
                    {option}
                  </label>
                )
              })}
            </div>
          )}

          {question.question_type === 'true_false' && (
            <div className="flex gap-2">
              {['正确', '错误'].map((option) => (
                <label
                  key={option}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-sm transition-colors',
                    value === option ? 'border-primary bg-accent/50' : 'hover:bg-accent/40',
                  )}
                >
                  <input
                    type="radio"
                    className="accent-primary"
                    checked={value === option}
                    onChange={() => onChange(option)}
                  />
                  {option}
                </label>
              ))}
            </div>
          )}

          {(question.question_type === 'fill_blank' || question.question_type === 'param_prediction') && (
            <Input
              value={typeof value === 'string' ? value : ''}
              onChange={(event) => onChange(event.target.value)}
              placeholder={question.question_type === 'param_prediction' ? '输入数值' : '输入答案'}
            />
          )}

          {question.source_quote && (
            <p className="flex items-start gap-1 text-xs text-muted-foreground">
              <BookOpen className="mt-0.5 h-3 w-3 shrink-0" />
              <span>原文依据（第 {question.page_num} 页）：{question.source_quote}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
