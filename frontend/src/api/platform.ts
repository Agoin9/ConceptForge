import { BASE_URL, request } from './client'
import type {
  CompareMultiResult,
  ComparisonRun,
  DeepSeekStatusInfo,
  GraphOverview,
  InsightRun,
  LibraryDocumentInfo,
  LibrarySearchResultInfo,
  RecommendPairInfo,
  RecordInfo,
  ReportRun,
} from '@/types'

/** 论文知识库：跨项目文档聚合 */
export function listLibraryDocuments(projectId?: number): Promise<LibraryDocumentInfo[]> {
  const query = projectId ? `?project_id=${projectId}` : ''
  return request<LibraryDocumentInfo[]>(`/v1/library/documents${query}`)
}

/** 论文知识库：关键词搜索 */
export function searchLibrary(query: string): Promise<LibrarySearchResultInfo> {
  return request<LibrarySearchResultInfo>(
    `/v1/library/search?q=${encodeURIComponent(query)}`,
  )
}

/** 全局实验记录 */
export function listRecords(params?: {
  projectId?: number
  experimentId?: number
  limit?: number
}): Promise<RecordInfo[]> {
  const search = new URLSearchParams()
  if (params?.projectId) search.set('project_id', String(params.projectId))
  if (params?.experimentId) search.set('experiment_id', String(params.experimentId))
  if (params?.limit) search.set('limit', String(params.limit))
  const qs = search.toString()
  return request<RecordInfo[]>(`/v1/records${qs ? `?${qs}` : ''}`)
}

/** 多组实验对比 */
export function compareRecords(runIds: number[]): Promise<CompareMultiResult> {
  return request<CompareMultiResult>('/v1/records/compare', {
    method: 'POST',
    body: JSON.stringify({ run_ids: runIds }),
  })
}

/** 文献关联推荐 */
export function listRecommendations(): Promise<RecommendPairInfo[]> {
  return request<RecommendPairInfo[]>('/v1/recommendations')
}

/** 全局知识图谱概览 */
export function getGraphOverview(): Promise<GraphOverview> {
  return request<GraphOverview>('/v1/graph/overview')
}

/** DeepSeek 配置状态 */
export function getDeepSeekStatus(): Promise<DeepSeekStatusInfo> {
  return request<DeepSeekStatusInfo>('/v1/system/deepseek-status')
}

/** 生成科研报告 */
export function generateReport(projectId: number): Promise<ReportRun> {
  return request<ReportRun>(`/v1/projects/${projectId}/reports/generate`, { method: 'POST' })
}

/** 最新科研报告 */
export function getLatestReport(projectId: number): Promise<ReportRun | null> {
  return request<ReportRun | null>(`/v1/projects/${projectId}/reports`)
}

/** 导出科研报告 Markdown */
export function exportReport(projectId: number): Promise<void> {
  return fetch(`${BASE_URL}/v1/projects/${projectId}/reports/export`)
    .then((response) => {
      if (!response.ok) throw new Error(`导出失败（HTTP ${response.status}）`)
      return response.blob()
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `report_${projectId}.md`
      anchor.click()
      URL.revokeObjectURL(url)
    })
}

/** 触发创新点探索 */
export function generateInsights(projectId: number): Promise<InsightRun> {
  return request<InsightRun>(`/v1/projects/${projectId}/insights/generate`, { method: 'POST' })
}

/** 最新创新点探索结果 */
export function getLatestInsights(projectId: number): Promise<InsightRun | null> {
  return request<InsightRun | null>(`/v1/projects/${projectId}/insights`)
}

/** 触发跨论文对比实验生成 */
export function generateComparison(
  projectId: number,
  documentIds: number[],
): Promise<ComparisonRun> {
  return request<ComparisonRun>(`/v1/projects/${projectId}/comparisons/generate`, {
    method: 'POST',
    body: JSON.stringify({ document_ids: documentIds }),
  })
}

/** 最新对比实验 */
export function getLatestComparison(projectId: number): Promise<ComparisonRun | null> {
  return request<ComparisonRun | null>(`/v1/projects/${projectId}/comparisons`)
}
