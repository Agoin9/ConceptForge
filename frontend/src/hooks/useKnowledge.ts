import { useCallback, useEffect, useState } from 'react'

import {
  getLatestExtraction,
  listConceptRelations,
  listConcepts,
  triggerExtraction,
} from '@/api/concepts'
import type { Concept, ConceptRelation, ExtractionRun } from '@/types'

const POLL_INTERVAL_MS = 3000

/**
 * 知识图谱数据 Hook：加载提取任务、概念与关系；
 * 提取任务处于 pending/processing 时每 3 秒轮询。
 */
export function useKnowledge(projectId: number) {
  const [extraction, setExtraction] = useState<ExtractionRun | null>(null)
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [relations, setRelations] = useState<ConceptRelation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [extracting, setExtracting] = useState(false)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      const [run, conceptList, relationList] = await Promise.all([
        getLatestExtraction(projectId),
        listConcepts(projectId),
        listConceptRelations(projectId),
      ])
      setExtraction(run)
      setConcepts(conceptList)
      setRelations(relationList)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const isProcessing =
    extraction?.status === 'pending' || extraction?.status === 'processing'

  useEffect(() => {
    if (!isProcessing) return
    const timer = window.setInterval(() => {
      void refresh()
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isProcessing, refresh])

  const extract = useCallback(async () => {
    setExtracting(true)
    setError(null)
    try {
      await triggerExtraction(projectId)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '提取失败，请稍后重试')
    } finally {
      setExtracting(false)
    }
  }, [projectId, refresh])

  return { extraction, concepts, relations, loading, error, extracting, extract, refresh }
}
