import { request } from './client'
import type { QuizDetail, QuizProgress, QuizSubmitResult, QuizSummary } from '@/types'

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
