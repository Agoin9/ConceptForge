import { ArrowRight, Loader2, ScanText } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { listProjects } from '@/api/projects'
import { getDocument, getDocumentSections, uploadDocument } from '@/api/documents'
import { DocumentUploader } from '@/components/documents/DocumentUploader'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import type { DocumentSection, Project } from '@/types'

const POLL_INTERVAL_MS = 2000

/** AI 论文解析（全局向导）：选项目 → 上传 → 解析进度 → 章节预览。 */
export default function ParsePage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState<number | null>(null)
  const [documentId, setDocumentId] = useState<number | null>(null)
  const [docStatus, setDocStatus] = useState<string | null>(null)
  const [sections, setSections] = useState<DocumentSection[]>([])
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listProjects({ page: 1, page_size: 100 })
      .then((data) => {
        setProjects(data.items)
        if (data.items.length > 0) setProjectId(data.items[0].id)
      })
      .catch(() => setError('项目列表加载失败'))
  }, [])

  // 解析状态轮询（按文档 ID 查询单个文档状态）
  const pollDocument = useCallback(async (docId: number) => {
    try {
      const doc = await getDocument(docId)
      setDocStatus(doc.status)
      if (doc.status === 'success') {
        setSections(await getDocumentSections(docId))
        return true
      }
      return doc.status === 'failed'
    } catch {
      return false
    }
  }, [])

  useEffect(() => {
    if (!documentId || (docStatus !== 'pending' && docStatus !== 'processing')) return
    const timer = window.setInterval(() => {
      void pollDocument(documentId)
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [documentId, docStatus, pollDocument])

  const handleUpload = async (file: File) => {
    if (projectId === null) {
      toast.error('请先选择项目')
      return
    }
    setUploading(true)
    setProgress(0)
    setError(null)
    setSections([])
    try {
      const doc = await uploadDocument(projectId, file, setProgress)
      setDocumentId(doc.id)
      setDocStatus('pending')
      toast.success('上传成功，正在解析…')
      await pollDocument(doc.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title="AI 论文解析" description="全局三步向导：选择项目 → 上传 PDF → 自动解析章节" />

      {/* Step 1：选择项目 */}
      <div className="rounded-xl border bg-card p-4">
        <p className="mb-2 text-sm font-medium">第一步：选择项目</p>
        {projects.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            还没有项目，请先到「我的项目」页创建
          </p>
        ) : (
          <select
            value={projectId ?? ''}
            onChange={(event) => setProjectId(Number(event.target.value))}
            className="flex h-9 w-full max-w-xs rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Step 2：上传 */}
      <div className="rounded-xl border bg-card p-4">
        <p className="mb-2 text-sm font-medium">第二步：上传论文 PDF</p>
        <DocumentUploader onUpload={handleUpload} uploading={uploading} progress={progress} />
        {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
      </div>

      {/* Step 3：解析结果 */}
      <div className="rounded-xl border bg-card p-4">
        <p className="mb-2 text-sm font-medium">第三步：解析结果</p>
        {docStatus === null ? (
          <p className="text-sm text-muted-foreground">上传后这里展示解析进度与章节预览</p>
        ) : docStatus === 'pending' || docStatus === 'processing' ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            正在解析文档…
          </div>
        ) : docStatus === 'failed' ? (
          <p className="text-sm text-destructive">解析失败：请确认 PDF 为文本版（扫描件请先 OCR）</p>
        ) : sections.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">解析成功，章节预览加载中…</p>
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
              <ScanText className="h-4 w-4" />
              解析成功：识别出 {sections.length} 个章节
            </p>
            <div className="max-h-48 space-y-1 overflow-y-auto">
              {sections.map((section) => (
                <p key={section.id} className="rounded-md bg-accent/40 px-3 py-1.5 text-xs">
                  <span className="font-medium">{section.title}</span>
                  <span className="ml-2 text-muted-foreground">第 {section.page_num} 页 · {section.section_type}</span>
                </p>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                size="sm"
                onClick={() => projectId !== null && navigate(`/projects/${projectId}/documents`)}
              >
                进入项目查看全文
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => projectId !== null && navigate(`/projects/${projectId}/knowledge`)}
              >
                提取概念
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate('/generate')}
              >
                生成实验
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
