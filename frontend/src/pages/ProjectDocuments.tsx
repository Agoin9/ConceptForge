import { AlertCircle, CheckCircle2, Clock, FileText, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'

import { mergeSections, getDocumentSections, uploadDocument } from '@/api/documents'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { DocumentReader } from '@/components/documents/DocumentReader'
import { DocumentUploader } from '@/components/documents/DocumentUploader'
import { SectionEditor } from '@/components/documents/SectionEditor'
import { Badge } from '@/components/ui/badge'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { Skeleton } from '@/components/ui/skeleton'
import { useDocuments } from '@/hooks/useDocuments'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import type { DocumentSection, DocumentStatus, PaperDocument, Project } from '@/types'
import { formatDate } from '@/utils/format'

function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  switch (status) {
    case 'success':
      return (
        <Badge
          variant="outline"
          className="shrink-0 gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        >
          <CheckCircle2 className="h-3 w-3" />
          解析成功
        </Badge>
      )
    case 'failed':
      return (
        <Badge variant="destructive" className="shrink-0 gap-1">
          <AlertCircle className="h-3 w-3" />
          解析失败
        </Badge>
      )
    case 'processing':
      return (
        <Badge variant="secondary" className="shrink-0 gap-1">
          <Loader2 className="h-3 w-3 animate-spin" />
          解析中
        </Badge>
      )
    default:
      return (
        <Badge variant="secondary" className="shrink-0 gap-1">
          <Clock className="h-3 w-3" />
          等待解析
        </Badge>
      )
  }
}

function DocumentRow({
  doc,
  active,
  onClick,
}: {
  doc: PaperDocument
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full flex-col gap-2 rounded-lg border p-3 text-left transition-colors',
        active ? 'border-primary bg-accent/50' : 'hover:bg-accent/40',
      )}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-medium">{doc.filename}</p>
        <DocumentStatusBadge status={doc.status} />
      </div>
      <p className="text-xs text-muted-foreground">{formatDate(doc.created_at)}</p>
      {doc.status === 'failed' && doc.error_message && (
        <p className="text-xs leading-5 text-destructive">解析失败：{doc.error_message}</p>
      )}
    </button>
  )
}

function ReaderSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-9 w-full" />
        ))}
      </div>
      <div className="space-y-3 rounded-xl border p-6">
        <Skeleton className="h-6 w-1/3" />
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
      </div>
    </div>
  )
}

/** 论文文档页：拖拽上传 PDF → 状态轮询 → 章节目录阅读。 */
export default function ProjectDocumentsPage() {
  const { project } = useOutletContext<{ project: Project }>()
  const { documents, loading, error, refresh } = useDocuments(project.id)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [sections, setSections] = useState<DocumentSection[]>([])
  const [sectionsLoading, setSectionsLoading] = useState(false)
  const [sectionsError, setSectionsError] = useState<string | null>(null)
  const [sectionsReload, setSectionsReload] = useState(0)

  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadError, setUploadError] = useState<string | null>(null)

  // 章节编辑：编辑器 / 右键菜单 / 合并确认
  const toast = useToast()
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorSection, setEditorSection] = useState<DocumentSection | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    section: DocumentSection
    hasNext: boolean
  } | null>(null)
  const [mergeTarget, setMergeTarget] = useState<DocumentSection | null>(null)

  const selected = documents.find((doc) => doc.id === selectedId) ?? null

  const reloadSections = useCallback(async (documentId: number) => {
    try {
      setSections(await getDocumentSections(documentId))
    } catch {
      /* 保持现状 */
    }
  }, [])

  const handleMerge = async () => {
    if (!selected || !mergeTarget) return
    const index = sections.findIndex((s) => s.id === mergeTarget.id)
    const next = index >= 0 && index < sections.length - 1 ? sections[index + 1] : null
    if (!next) return
    try {
      await mergeSections(selected.id, mergeTarget.id, next.id)
      toast.success('章节已合并')
      setMergeTarget(null)
      void reloadSections(selected.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '合并失败')
    }
  }

  // 默认选中第一个解析成功的文档
  useEffect(() => {
    if (selectedId !== null) return
    const firstSuccess = documents.find((doc) => doc.status === 'success')
    if (firstSuccess) setSelectedId(firstSuccess.id)
  }, [documents, selectedId])

  // 选中文档解析成功后加载章节
  useEffect(() => {
    if (!selected || selected.status !== 'success') {
      setSections([])
      return
    }
    let cancelled = false
    setSectionsLoading(true)
    setSectionsError(null)
    getDocumentSections(selected.id)
      .then((data) => {
        if (!cancelled) setSections(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSectionsError(err instanceof Error ? err.message : '章节加载失败')
        }
      })
      .finally(() => {
        if (!cancelled) setSectionsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selected?.id, selected?.status, sectionsReload])

  const handleUpload = async (file: File) => {
    setUploadError(null)
    setUploading(true)
    setUploadProgress(0)
    try {
      const doc = await uploadDocument(project.id, file, setUploadProgress)
      setSelectedId(doc.id)
      await refresh()
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : '上传失败，请稍后重试')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="论文文档"
        description={`项目「${project.name}」的论文管理：上传 PDF 后自动提取文本并按标题层级拆分章节`}
      />

      <DocumentUploader onUpload={handleUpload} uploading={uploading} progress={uploadProgress} />
      {uploadError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {uploadError}
        </p>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-16 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="暂无论文文档"
          description="在上方拖拽上传 PDF 论文，系统将自动提取文本并拆分章节"
        />
      ) : (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {documents.map((doc) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                active={doc.id === selectedId}
                onClick={() => setSelectedId(doc.id)}
              />
            ))}
          </div>

          {selected &&
            (selected.status === 'success' ? (
              sectionsLoading ? (
                <ReaderSkeleton />
              ) : sectionsError ? (
                <ErrorState
                  message={sectionsError}
                  onRetry={() => setSectionsReload((n) => n + 1)}
                />
              ) : (
                <DocumentReader
                  sections={sections}
                  onEditSection={(section) => {
                    setEditorSection(section)
                    setEditorOpen(true)
                  }}
                  onSectionContextMenu={(section, position) => {
                    const index = sections.findIndex((s) => s.id === section.id)
                    setContextMenu({
                      ...position,
                      section,
                      hasNext: index >= 0 && index < sections.length - 1,
                    })
                  }}
                />
              )
            ) : selected.status === 'failed' ? (
              <ErrorState message={selected.error_message ?? '解析失败，请确认 PDF 为文本版'} />
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed py-16 text-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {selected.status === 'pending' ? '等待解析…' : '正在解析文档…'}
                </p>
              </div>
            ))}
        </div>
      )}

      {/* 章节编辑器 */}
      <SectionEditor
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSaved={() => {
          if (selected) void reloadSections(selected.id)
        }}
        documentId={selected?.id ?? 0}
        section={editorSection}
      />

      {/* 目录右键菜单 */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} />
          <div
            className="fixed z-50 w-44 overflow-hidden rounded-md border bg-popover py-1 shadow-md"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <button
              className="block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
              onClick={() => {
                setEditorSection(contextMenu.section)
                setEditorOpen(true)
                setContextMenu(null)
              }}
            >
              编辑章节
            </button>
            <button
              className="block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
              onClick={() => {
                setEditorSection(contextMenu.section)
                setEditorOpen(true)
                setContextMenu(null)
              }}
            >
              拆分章节
            </button>
            <button
              disabled={!contextMenu.hasNext}
              className="block w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent disabled:opacity-40"
              onClick={() => {
                setMergeTarget(contextMenu.section)
                setContextMenu(null)
              }}
            >
              与下一节合并
            </button>
          </div>
        </>
      )}

      {/* 合并确认 */}
      <ConfirmModal
        open={mergeTarget !== null}
        onClose={() => setMergeTarget(null)}
        title="合并章节"
        description={`确定将「${mergeTarget?.title ?? ''}」与其后一节合并？后一节的内容会并入本节，此操作不可撤销。`}
        confirmText="确认合并"
        onConfirm={() => void handleMerge()}
      />
    </div>
  )
}
