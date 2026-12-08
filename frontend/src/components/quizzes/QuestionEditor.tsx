import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { createQuestion, updateQuestion } from '@/api/quizzes'
import { listConcepts } from '@/api/concepts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import type { Concept, QuizQuestion } from '@/types'

const TYPE_OPTIONS = [
  { value: 'single_choice', label: '单选题' },
  { value: 'multiple_choice', label: '多选题' },
  { value: 'true_false', label: '判断题' },
  { value: 'fill_blank', label: '填空题' },
  { value: 'param_prediction', label: '参数预测题' },
]

interface QuestionEditorProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  projectId: number
  quizId: number
  initial?: QuizQuestion | null // 传入则为编辑模式
}

/** 题目编辑器：手动加题 / 修订（支持全部题型）。 */
export function QuestionEditor({
  open,
  onClose,
  onSaved,
  projectId,
  quizId,
  initial,
}: QuestionEditorProps) {
  const toast = useToast()
  const [questionType, setQuestionType] = useState('single_choice')
  const [content, setContent] = useState('')
  const [optionsText, setOptionsText] = useState('')
  const [answer, setAnswer] = useState('')
  const [explanation, setExplanation] = useState('')
  const [conceptId, setConceptId] = useState<number | null>(null)
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const needsOptions =
    questionType === 'single_choice' || questionType === 'multiple_choice'

  useEffect(() => {
    if (!open) return
    setQuestionType(initial?.question_type ?? 'single_choice')
    setContent(initial?.content ?? '')
    setOptionsText((initial?.options ?? []).join('\n'))
    setAnswer(initial ? (Array.isArray(initial.answer) ? initial.answer.join(',') : initial.answer) : '')
    setExplanation(initial?.explanation ?? '')
    setConceptId(initial?.concept_id ?? null)
    setError(null)
    listConcepts(projectId)
      .then(setConcepts)
      .catch(() => setConcepts([]))
  }, [open, initial, projectId])

  const handleSave = async () => {
    if (!content.trim() || !answer.trim()) {
      setError('题干与答案不能为空')
      return
    }
    const options = needsOptions
      ? optionsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
      : null
    if (needsOptions && (options?.length ?? 0) < 2) {
      setError('选择题至少需要 2 个选项（每行一个）')
      return
    }
    setSaving(true)
    setError(null)
    const payload = {
      question_type: questionType,
      content: content.trim(),
      options,
      answer: answer.trim(),
      explanation: explanation.trim() || null,
      concept_id: conceptId,
    }
    try {
      if (initial) {
        await updateQuestion(initial.id, payload)
        toast.success('题目已修订')
      } else {
        await createQuestion(projectId, quizId, payload)
        toast.success('题目已添加')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? '编辑题目' : '手动加题'}
      className="max-w-lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <p className="text-sm font-medium">题型</p>
            <select
              value={questionType}
              onChange={(event) => setQuestionType(event.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">关联概念（可选）</p>
            <select
              value={conceptId ?? ''}
              onChange={(event) => setConceptId(event.target.value ? Number(event.target.value) : null)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="">不关联</option>
              {concepts.map((concept) => (
                <option key={concept.id} value={concept.id}>
                  {concept.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">题干</p>
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={3}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {needsOptions && (
          <div className="space-y-2">
            <p className="text-sm font-medium">选项（每行一个，如 A. 选项内容）</p>
            <textarea
              value={optionsText}
              onChange={(event) => setOptionsText(event.target.value)}
              rows={4}
              className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium">
            标准答案
            {questionType === 'multiple_choice'
              ? '（选项字母，逗号分隔，如 A,C）'
              : questionType === 'single_choice'
                ? '（选项字母，如 A）'
                : questionType === 'param_prediction'
                  ? '（数值）'
                  : ''}
          </p>
          <Input value={answer} onChange={(event) => setAnswer(event.target.value)} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">解析</p>
          <textarea
            value={explanation}
            onChange={(event) => setExplanation(event.target.value)}
            rows={2}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            保存
          </Button>
        </div>
      </div>
    </Modal>
  )
}
