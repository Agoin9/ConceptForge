import { BASE_URL, request } from './client'
import type { PresentationRun } from '@/types'

/** 触发生成讲解脚本 */
export function generatePresentation(projectId: number): Promise<PresentationRun> {
  return request<PresentationRun>(`/v1/projects/${projectId}/presentations/generate`, {
    method: 'POST',
  })
}

/** 最新讲解脚本 */
export function getLatestPresentation(projectId: number): Promise<PresentationRun | null> {
  return request<PresentationRun | null>(`/v1/projects/${projectId}/presentations`)
}

/** 导出 Markdown 并触发下载 */
export function exportPresentation(projectId: number): Promise<void> {
  return fetch(`${BASE_URL}/v1/projects/${projectId}/presentations/export`)
    .then((response) => {
      if (!response.ok) throw new Error(`导出失败（HTTP ${response.status}）`)
      return response.blob()
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `presentation_${projectId}.md`
      anchor.click()
      URL.revokeObjectURL(url)
    })
}
