import { request } from './client'
import type { Concept, ConceptRelation, ExtractionRun } from '@/types'

/** 触发概念提取（后台执行） */
export function triggerExtraction(projectId: number): Promise<ExtractionRun> {
  return request<ExtractionRun>(`/v1/projects/${projectId}/concepts/extract`, {
    method: 'POST',
  })
}

/** 最新提取任务状态（轮询；从未提取过时为 null） */
export function getLatestExtraction(projectId: number): Promise<ExtractionRun | null> {
  return request<ExtractionRun | null>(`/v1/projects/${projectId}/concepts/extraction`)
}

/** 概念列表（含原文依据与页码） */
export function listConcepts(projectId: number): Promise<Concept[]> {
  return request<Concept[]>(`/v1/projects/${projectId}/concepts`)
}

/** 概念关系列表（含两端名称） */
export function listConceptRelations(projectId: number): Promise<ConceptRelation[]> {
  return request<ConceptRelation[]>(`/v1/projects/${projectId}/concepts/relations`)
}
