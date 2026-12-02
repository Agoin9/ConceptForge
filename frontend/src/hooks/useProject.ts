import { useCallback, useEffect, useState } from 'react'

import { getProject } from '@/api/projects'
import type { Project } from '@/types'

/** 单个项目数据 Hook：projectId 为 null 表示 ID 无效。 */
export function useProject(projectId: number | null) {
  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (projectId === null) return
    setLoading(true)
    setError(null)
    try {
      setProject(await getProject(projectId))
    } catch (err) {
      setProject(null)
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    if (projectId === null) {
      setProject(null)
      setError('无效的项目 ID')
      setLoading(false)
      return
    }
    void refresh()
  }, [projectId, refresh])

  return { project, loading, error, refresh }
}
