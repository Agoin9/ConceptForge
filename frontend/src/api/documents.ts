import { ApiError, BASE_URL, request } from './client'
import type { ApiResponse, DocumentSection, PaperDocument } from '@/types'

/** 项目文档列表（含解析状态） */
export function listDocuments(projectId: number): Promise<PaperDocument[]> {
  return request<PaperDocument[]>(`/v1/projects/${projectId}/documents`)
}

/** 文档章节列表（标题层级拆分结果） */
export function getDocumentSections(documentId: number): Promise<DocumentSection[]> {
  return request<DocumentSection[]>(`/v1/documents/${documentId}/sections`)
}

/**
 * 上传 PDF（使用 XHR 以支持上传进度回调）。
 * onProgress 收到 0-100 的百分比。
 */
export function uploadDocument(
  projectId: number,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<PaperDocument> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${BASE_URL}/v1/projects/${projectId}/documents`)

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100))
        }
      }
    }

    xhr.onload = () => {
      let body: ApiResponse<PaperDocument>
      try {
        body = JSON.parse(xhr.responseText) as ApiResponse<PaperDocument>
      } catch {
        reject(new ApiError(xhr.status || 500, `请求失败（HTTP ${xhr.status}）`))
        return
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.code === 200 && body.data) {
        resolve(body.data)
      } else {
        reject(
          new ApiError(
            body.code || xhr.status || 500,
            body.message || `请求失败（HTTP ${xhr.status}）`,
          ),
        )
      }
    }
    xhr.onerror = () => reject(new ApiError(0, '上传失败，请检查网络或后端服务'))

    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  })
}
