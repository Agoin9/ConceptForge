import { request } from './client'
import type {
  AnalysisRun,
  ExperimentDetail,
  ExperimentSummary,
  GenerationRun,
  RunResult,
  UESDocument,
  VerificationRun,
} from '@/types'

/** 最新可行性分析报告 */
export function getLatestAnalysis(documentId: number): Promise<AnalysisRun | null> {
  return request<AnalysisRun | null>(`/v1/documents/${documentId}/analysis`)
}

/** 触发可行性分析 */
export function triggerAnalysis(documentId: number): Promise<AnalysisRun> {
  return request<AnalysisRun>(`/v1/documents/${documentId}/analysis`, { method: 'POST' })
}

/** 项目实验列表 */
export function listExperiments(projectId: number): Promise<ExperimentSummary[]> {
  return request<ExperimentSummary[]>(`/v1/projects/${projectId}/experiments`)
}

/** 实验详情（含 UES 配置与验证等级） */
export function getExperiment(experimentId: number): Promise<ExperimentDetail> {
  return request<ExperimentDetail>(`/v1/experiments/${experimentId}`)
}

/** 触发实验自动生成 */
export function generateExperiment(documentId: number): Promise<GenerationRun> {
  return request<GenerationRun>(`/v1/documents/${documentId}/experiments/generate`, {
    method: 'POST',
  })
}

/** 最新生成任务（含设计方案与 UES 草稿） */
export function getLatestGeneration(documentId: number): Promise<GenerationRun | null> {
  return request<GenerationRun | null>(`/v1/documents/${documentId}/experiments/generation`)
}

/** 确认创建实验（提交可能被用户修改过的 UES） */
export function confirmExperiment(
  documentId: number,
  ues: UESDocument,
): Promise<ExperimentDetail> {
  return request<ExperimentDetail>(`/v1/documents/${documentId}/experiments/confirm`, {
    method: 'POST',
    body: JSON.stringify({ ues }),
  })
}

/** 执行引擎指令 */
export function runCommand(
  experimentId: number,
  command: 'step' | 'run' | 'pause' | 'reset' | 'update_params',
  values?: Record<string, unknown>,
): Promise<RunResult> {
  return request<RunResult>(`/v1/experiments/${experimentId}/run`, {
    method: 'POST',
    body: JSON.stringify({ command, values: values ?? {} }),
  })
}

/** 当前执行状态 */
export function getExperimentState(experimentId: number): Promise<RunResult> {
  return request<RunResult>(`/v1/experiments/${experimentId}/state`)
}

/** 保存当前参数为新版本 */
export function saveExperiment(experimentId: number): Promise<ExperimentDetail> {
  return request<ExperimentDetail>(`/v1/experiments/${experimentId}/save`, {
    method: 'POST',
  })
}

/** 最新验证报告 */
export function getVerification(experimentId: number): Promise<VerificationRun | null> {
  return request<VerificationRun | null>(`/v1/experiments/${experimentId}/verification`)
}
