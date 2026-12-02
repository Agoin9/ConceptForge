import { useCallback, useEffect, useState } from 'react'

import { listProjects } from '@/api/projects'
import type { Project } from '@/types'

interface UseProjectsOptions {
  user_id?: number
}

/** 项目列表数据 Hook：自动加载 + 手动刷新。 */
export function useProjects(options: UseProjectsOptions = {}) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listProjects({ user_id: options.user_id, page: 1, page_size: 100 })
      setProjects(data.items)
    } catch (err) {
      setProjects([])
      setError(err instanceof Error ? err.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [options.user_id])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { projects, loading, error, refresh }
}
