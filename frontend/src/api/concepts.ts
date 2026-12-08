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

// ===== 概念/关系手动增删改 =====

export interface ConceptPayload {
  name: string
  definition?: string | null
  concept_type?: string
  source_quote?: string
  page_num?: number
  source_section_id?: number | null
}

/** 手动新增概念（source_type=manual） */
export function createConcept(projectId: number, payload: ConceptPayload): Promise<Concept> {
  return request<Concept>(`/v1/projects/${projectId}/concepts`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/** 手动修订概念（标记人工修订） */
export function updateConcept(conceptId: number, payload: Partial<ConceptPayload>): Promise<Concept> {
  return request<Concept>(`/v1/concepts/${conceptId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/** 删除概念（连带删除关系） */
export function deleteConcept(conceptId: number): Promise<null> {
  return request<null>(`/v1/concepts/${conceptId}`, { method: 'DELETE' })
}

/** 手动新增概念关系 */
export function createRelation(
  projectId: number,
  sourceConceptId: number,
  targetConceptId: number,
  relationType: string,
): Promise<ConceptRelation> {
  return request<ConceptRelation>(`/v1/projects/${projectId}/concepts/relations`, {
    method: 'POST',
    body: JSON.stringify({
      source_concept_id: sourceConceptId,
      target_concept_id: targetConceptId,
      relation_type: relationType,
    }),
  })
}

/** 修改关系类型 */
export function updateRelation(relationId: number, relationType: string): Promise<ConceptRelation> {
  return request<ConceptRelation>(`/v1/concepts/relations/${relationId}`, {
    method: 'PUT',
    body: JSON.stringify({ relation_type: relationType }),
  })
}

/** 删除关系 */
export function deleteRelation(relationId: number): Promise<null> {
  return request<null>(`/v1/concepts/relations/${relationId}`, { method: 'DELETE' })
}
