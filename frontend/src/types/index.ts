// 全局共享的 TypeScript 类型定义（业务实体与 API 响应）
// 约定：跨组件共享的类型在此定义，并从本文件统一导出。

/** 后端统一响应格式 */
export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T | null
}

/** 项目 */
export interface Project {
  id: number
  user_id: number
  name: string
  type: string
  created_at: string
}

/** 项目分页列表 */
export interface ProjectListData {
  items: Project[]
  total: number
  page: number
  page_size: number
}

/** 文档解析状态 */
export type DocumentStatus = 'pending' | 'processing' | 'success' | 'failed'

/** 论文文档 */
export interface PaperDocument {
  id: number
  project_id: number
  filename: string
  file_path: string
  status: DocumentStatus
  error_message: string | null
  created_at: string
}

/** 文档章节 */
export interface DocumentSection {
  id: number
  document_id: number
  title: string
  content: string
  page_num: number
  section_type: string
}

/** 概念类别 */
export type ConceptCategory =
  | 'problem'
  | 'concept'
  | 'formula'
  | 'algorithm'
  | 'parameter'
  | 'io'

/** 知识概念（含原文依据） */
export interface Concept {
  id: number
  project_id: number
  name: string
  definition: string | null
  concept_type: ConceptCategory
  source_quote: string
  page_num: number
  source_section_id: number | null
  source_section_title: string | null
}

/** 概念关系 */
export interface ConceptRelation {
  id: number
  source_concept_id: number
  target_concept_id: number
  relation_type: string
  source_name: string
  target_name: string
}

/** 提取任务状态 */
export type ExtractionStatus = 'pending' | 'processing' | 'success' | 'failed'

/** 概念提取任务 */
export interface ExtractionRun {
  id: number
  project_id: number
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  error_message: string | null
  created_at: string
}

// ===== 实验（UES）相关类型 =====

export interface UESParameter {
  name: string
  param_type: 'float' | 'int' | 'bool' | 'string' | 'enum'
  default: unknown
  min?: number | null
  max?: number | null
  step?: number | null
  options?: string[] | null
  unit?: string | null
  description?: string | null
}

export interface UESComputationStep {
  id: string
  name: string
  inputs: string[]
  outputs: string[]
  logic: string
  description?: string | null
}

export interface UESStateVar {
  name: string
  initial_value: unknown
  description?: string | null
}

export interface UESVisualization {
  id: string
  chart_type: string
  title?: string | null
  bindings: Record<string, string>
  options?: Record<string, unknown>
}

export interface UESInteraction {
  id: string
  target: string
  interaction_type: 'slider' | 'stepper' | 'toggle' | 'drag' | 'select' | 'button'
  min?: number | null
  max?: number | null
  step?: number | null
  options?: string[] | null
  label?: string | null
  description?: string | null
}

export interface UESEvidence {
  quote: string
  page_num: number
  source?: string | null
  note?: string | null
}

export interface UESDocument {
  version: string
  type: string
  metadata: {
    name: string
    domain: string
    description: string
    tags: string[]
    source_papers: { title: string; authors?: string[]; venue?: string | null; year?: number | null; document_id?: number | null }[]
  }
  objective: { statement: string; hypotheses: string[]; success_criteria: string[] }
  evidence: UESEvidence[]
  inputs: { name: string; data_type: string; default?: unknown; description?: string | null }[]
  parameters: UESParameter[]
  computation: UESComputationStep[]
  state: UESStateVar[]
  visualization: UESVisualization[]
  interactions: UESInteraction[]
  outputs: { name: string; data_type: string; format?: string | null; description?: string | null }[]
  assumptions: { statement: string; impact?: string | null }[]
  tests: { id: string; name: string; parameters: Record<string, unknown>; expected: Record<string, unknown>; description?: string | null }[]
}

export interface ExperimentSummary {
  id: number
  project_id: number
  name: string
  type: string
  status: string
  created_at: string
}

export interface ExperimentDetail extends ExperimentSummary {
  spec: UESDocument | null
  spec_version: number | null
  verification_level: string | null
  verification_status: string | null
}

export interface GenerationRun {
  id: number
  document_id: number
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  design: Record<string, unknown> | null
  ues: UESDocument | null
  error_message: string | null
  created_at: string
}

export interface VerificationReport {
  authenticity_level: string
  level_reason: string
  config_check: { passed: boolean; issues: string[] }
  calculation_check: { passed: boolean; tests_run: number; tests_passed: number; details: { id: string; name?: string; passed: boolean; status: string; iterations: number; failures: string[] }[] }
  interaction_check: { passed: boolean; details: string[] }
  evidence_check: { grounded_steps: string[]; ungrounded_steps: string[]; evidence_count: number; assumption_count: number; ai_assumptions: string[] }
  issues: string[]
  suggestions: string[]
}

export interface VerificationRun {
  id: number
  experiment_id: number
  status: ExtractionStatus
  report: VerificationReport | null
  error_message: string | null
  created_at: string
}

export interface RunResult {
  status: string
  iteration: number
  converged: boolean
  params: Record<string, unknown>
  state: Record<string, unknown>
  vars: Record<string, unknown>
  log: string[]
  loss_exploded: boolean
  error: string | null
}

export interface AnalysisRun {
  id: number
  document_id: number
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  report: FeasibilityReport | null
  error_message: string | null
  created_at: string
}

export interface FeasibilityReport {
  summary: string
  experiment_type: string
  feasibility_score: number
  has_clear_method: boolean
  has_manipulable_variables: boolean
  has_computable_formulas: boolean
  requires_external_dataset: boolean
  dataset_description: string | null
  missing_parameters: string[]
  core_formulas: string[]
  manipulable_variables: string[]
  simplified: boolean
  simplification_note: string | null
  suggested_title: string | null
  suggested_summary: string | null
  questions_for_user: string[]
  evidence: { quote: string; page_num: number; source?: string | null }[]
}
