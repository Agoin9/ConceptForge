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
  updated_at: string | null
  updated_by: string | null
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
  source_type: 'ai' | 'manual'
  updated_at: string | null
  updated_by: string | null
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

export type ExperimentErrorType =
  | 'param_error'
  | 'index_error'
  | 'compute_error'
  | 'sandbox_error'
  | 'timeout_error'
  | 'engine_error'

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
  error_type: ExperimentErrorType | null
  error_step: string | null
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

// ===== 实验运行记录与对比 =====

export interface ExperimentRun {
  id: number
  experiment_id: number
  note: string
  params: Record<string, unknown>
  result: {
    status: string
    iteration: number
    converged: boolean
    state: Record<string, unknown>
    loss_exploded: boolean
    error: string | null
  }
  created_at: string
}

export interface DiffItem {
  key: string
  value_a: unknown
  value_b: unknown
}

export interface CompareResult {
  run_a: ExperimentRun
  run_b: ExperimentRun
  params_diff: DiffItem[]
  result_diff: DiffItem[]
  metrics_diff: DiffItem[]
}

// ===== 学习评测 =====

export interface QuizSummary {
  id: number
  project_id: number
  title: string
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  error_message: string | null
  question_count: number
  created_at: string
}

export interface QuizQuestion {
  id: number
  quiz_id: number
  concept_id: number | null
  concept_name: string | null
  experiment_id: number | null
  content: string
  question_type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' | 'param_prediction'
  options: string[] | null
  answer: string
  explanation: string | null
  source_quote: string | null
  page_num: number | null
}

export interface QuizDetail extends QuizSummary {
  questions: QuizQuestion[]
}

export interface WrongDiagnosis {
  question_id: number
  error_type: string
  error_type_label: string
  concept_name: string | null
  recommended_experiment_id: number | null
  recommendation: string | null
}

export interface QuestionResult {
  question_id: number
  correct: boolean
  user_answer: unknown
  standard_answer: string
  explanation: string | null
  diagnosis: WrongDiagnosis | null
}

export interface QuizSubmitResult {
  submission_id: number
  quiz_id: number
  score: number
  correct_count: number
  total: number
  questions: QuestionResult[]
  diagnoses: WrongDiagnosis[]
}

export interface KnowledgePointStat {
  concept_name: string
  concept_type: string | null
  attempts: number
  correct: number
  mastery: number
}

export interface QuizProgress {
  points: KnowledgePointStat[]
  error_types: { error_type: string; label: string; count: number }[]
  weak_points: KnowledgePointStat[]
  to_review: KnowledgePointStat[]
  total_attempts: number
  average_score: number
}

// ===== 组会讲解 =====

export interface PresentationSection {
  id: string
  title: string
  content: string
  evidence: { quote: string; page_num: number | null; source: string | null }[]
  experiment_id: number | null
}

export interface PresentationScript {
  title: string
  sections: PresentationSection[]
  discussion: { question: string; category: string | null }[]
}

export interface PresentationRun {
  id: number
  project_id: number
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  script: PresentationScript | null
  error_message: string | null
  created_at: string
}

// ===== 平台级功能类型 =====

export interface LibraryDocumentInfo {
  id: number
  filename: string
  status: string
  created_at: string
  project_id: number
  project_name: string
  section_count: number
  concept_count: number
}

export interface LibrarySearchResultInfo {
  query: string
  documents: LibraryDocumentInfo[]
  concepts: {
    id: number
    name: string
    concept_type: string
    definition: string | null
    page_num: number
    project_id: number
    project_name: string
  }[]
}

export interface RecordInfo {
  id: number
  experiment_id: number
  experiment_name: string
  experiment_type: string
  project_id: number
  project_name: string
  note: string
  params: Record<string, unknown>
  result: {
    status: string
    iteration: number
    converged: boolean
    state: Record<string, unknown>
    loss_exploded: boolean
    error: string | null
  }
  created_at: string
}

export interface CompareMultiResult {
  runs: RecordInfo[]
  params_diff: { key: string; values: Record<string, unknown> }[]
  metrics: { key: string; values: Record<string, unknown> }[]
  series: { run_id: number; note: string; name: string; data: number[] }[]
}

export interface RecommendPairInfo {
  doc_a_id: number
  doc_a_name: string
  doc_a_project: string
  doc_b_id: number
  doc_b_name: string
  doc_b_project: string
  shared_concepts: string[]
  overlap_score: number
}

export interface GraphOverview {
  nodes: {
    id: number
    name: string
    concept_type: string
    project_id: number
    project_name: string
  }[]
  edges: { source: number; target: number; relation_type: string }[]
}

export interface DeepSeekStatusInfo {
  configured: boolean
  key_hint: string | null
  base_url: string
  model: string
}

export interface ReportRun {
  id: number
  project_id: number
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  report: {
    title?: string
    summary?: string
    conclusions?: string[]
    limitations?: string[]
    experiments?: { id: number; name: string; type: string; status: string }[]
    records?: Record<string, unknown>[]
    evidence?: { quote: string; page_num: number | null }[]
    assumptions?: { statement: string; source_type?: string }[]
  } | null
  error_message: string | null
  created_at: string
}

export interface ComparisonAlignment {
  unified_metrics: string[]
  papers: {
    slug: string
    document_id: number
    name?: string
    method_summary?: string
    key_params?: { name: string; role?: string }[]
    evidence: { quote: string; page_num: number; source?: string | null }[]
  }[]
  unified_conditions: string[]
  inherent_differences: string[]
  fairness_note?: string
}

export interface ComparisonRun {
  id: number
  project_id: number
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  document_ids: number[]
  experiment_id: number | null
  alignment: ComparisonAlignment | null
  ues: UESDocument | null
  error_message: string | null
  created_at: string
}

export interface InsightRun {
  id: number
  project_id: number
  status: ExtractionStatus
  method: 'deepseek' | 'fallback'
  result: {
    limitations?: { statement: string; basis?: string }[]
    hypotheses?: { statement: string; rationale?: string; expected_effect?: string }[]
    suggested_experiments?: {
      title: string
      description?: string
      param_changes?: Record<string, unknown>
      based_on_experiment?: string | null
    }[]
  } | null
  error_message: string | null
  created_at: string
}
