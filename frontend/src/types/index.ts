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
