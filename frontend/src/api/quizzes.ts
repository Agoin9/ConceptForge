import { request } from './client'
import type { QuizDetail, QuizProgress, QuizQuestion, QuizSubmitResult, QuizSummary } from '@/types'

/** 触发测验生成 */
export function generateQuiz(projectId: number): Promise<QuizSummary> {
  return request<QuizSummary>(`/v1/projects/${projectId}/quizzes/generate`, {
    method: 'POST',
  })
}

/** 测验列表 */
export function listQuizzes(projectId: number): Promise<QuizSummary[]> {
  return request<QuizSummary[]>(`/v1/projects/${projectId}/quizzes`)
}

/** 测验详情（含题目） */
export function getQuiz(projectId: number, quizId: number): Promise<QuizDetail> {
  return request<QuizDetail>(`/v1/projects/${projectId}/quizzes/${quizId}`)
}

/** 提交答案并评分 */
export function submitQuiz(
  projectId: number,
  quizId: number,
  answers: Record<string, unknown>,
): Promise<QuizSubmitResult> {
  return request<QuizSubmitResult>(`/v1/projects/${projectId}/quizzes/${quizId}/submit`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  })
}

/** 学习进度统计 */
export function getQuizProgress(projectId: number): Promise<QuizProgress> {
  return request<QuizProgress>(`/v1/projects/${projectId}/quizzes/progress`)
}

// ===== 题目手动增删改 =====

export interface QuestionPayload {
  question_type: string
  content: string
  options?: string[] | null
  answer: string
  explanation?: string | null
  concept_id?: number | null
  experiment_id?: number | null
  source_quote?: string | null
  page_num?: number | null
}

/** 手动新增题目 */
export function createQuestion(
  projectId: number,
  quizId: number,
  payload: QuestionPayload,
): Promise<QuizQuestion> {
  return request<QuizQuestion>(`/v1/projects/${projectId}/quizzes/${quizId}/questions`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/** 手动修订题目 */
export function updateQuestion(
  questionId: number,
  payload: Partial<QuestionPayload>,
): Promise<QuizQuestion> {
  return request<QuizQuestion>(`/v1/questions/${questionId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/** 删除题目 */
export function deleteQuestion(questionId: number): Promise<null> {
  return request<null>(`/v1/questions/${questionId}`, { method: 'DELETE' })
}

/** 调整题目顺序 */
export function reorderQuestions(
  projectId: number,
  quizId: number,
  questionIds: number[],
): Promise<null> {
  return request<null>(`/v1/projects/${projectId}/quizzes/${quizId}/reorder`, {
    method: 'PUT',
    body: JSON.stringify({ question_ids: questionIds }),
  })
}
