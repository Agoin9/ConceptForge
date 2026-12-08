import { request } from './client'
import type {
  AnalysisRun,
  CompareResult,
  ExperimentDetail,
  ExperimentRun,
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

// ===== 运行记录与对比 =====

/** 保存当前运行记录（服务端从引擎会话抓取参数与结果） */
export function saveRun(experimentId: number, note: string): Promise<ExperimentRun> {
  return request<ExperimentRun>(`/v1/experiments/${experimentId}/runs`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  })
}

/** 实验历史运行记录 */
export function listRuns(experimentId: number): Promise<ExperimentRun[]> {
  return request<ExperimentRun[]>(`/v1/experiments/${experimentId}/runs`)
}

/** 运行记录详情（加载历史配置用） */
export function getRun(runId: number): Promise<ExperimentRun> {
  return request<ExperimentRun>(`/v1/experiments/runs/${runId}`)
}

/** 删除运行记录 */
export function deleteRun(runId: number): Promise<null> {
  return request<null>(`/v1/experiments/runs/${runId}`, { method: 'DELETE' })
}

/** 双实验对比 */
export function compareRuns(runIdA: number, runIdB: number): Promise<CompareResult> {
  return request<CompareResult>('/v1/experiments/compare', {
    method: 'POST',
    body: JSON.stringify({ run_id_a: runIdA, run_id_b: runIdB }),
  })
}

// ===== 实验配置编辑与版本管理 =====

export interface SpecVersion {
  version: number
  source: 'ai' | 'manual'
  note: string | null
  created_at: string | null
}

/** 修订实验名称 */
export function updateExperiment(experimentId: number, name: string): Promise<ExperimentDetail> {
  return request<ExperimentDetail>(`/v1/experiments/${experimentId}`, {
    method: 'PUT',
    body: JSON.stringify({ name }),
  })
}

/** 保存手动修改后的配置（Schema 校验，新版本） */
export function saveSpec(
  experimentId: number,
  ues: UESDocument,
  note: string,
  name?: string,
): Promise<ExperimentDetail> {
  return request<ExperimentDetail>(`/v1/experiments/${experimentId}/spec/save`, {
    method: 'POST',
    body: JSON.stringify({ name: name ?? undefined, ues, note }),
  })
}

/** 回退到历史版本 */
export function rollbackSpec(experimentId: number, version: number): Promise<ExperimentDetail> {
  return request<ExperimentDetail>(`/v1/experiments/${experimentId}/spec/rollback`, {
    method: 'POST',
    body: JSON.stringify({ version }),
  })
}

/** 配置版本列表 */
export function listSpecVersions(experimentId: number): Promise<SpecVersion[]> {
  return request<SpecVersion[]>(`/v1/experiments/${experimentId}/versions`)
}
