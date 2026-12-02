import { useCallback, useEffect, useState } from 'react'

import { listDocuments } from '@/api/documents'
import type { PaperDocument } from '@/types'

const POLL_INTERVAL_MS = 2000

/**
 * 项目文档列表 Hook：自动加载；存在 pending / processing 文档时
 * 每 2 秒轮询一次状态，全部进入终态后停止。
 */
export function useDocuments(projectId: number) {
  const [documents, setDocuments] = useState<PaperDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setError(null)
    try {
      setDocuments(await listDocuments(projectId))
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const hasActive = documents.some(
    (doc) => doc.status === 'pending' || doc.status === 'processing',
  )

  useEffect(() => {
    if (!hasActive) return
    const timer = window.setInterval(() => {
      void refresh()
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [hasActive, refresh])

  return { documents, loading, error, refresh }
}
