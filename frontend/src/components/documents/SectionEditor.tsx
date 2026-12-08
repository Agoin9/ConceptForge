import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { splitSection, updateSection } from '@/api/documents'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import type { DocumentSection } from '@/types'

interface SectionEditorProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  documentId: number
  section: DocumentSection | null
}

/** 章节编辑器：修订标题/正文（修订记录自动写入），支持拆分。 */
export function SectionEditor({ open, onClose, onSaved, documentId, section }: SectionEditorProps) {
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [splitPosition, setSplitPosition] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !section) return
    setTitle(section.title)
    setContent(section.content)
    setSplitPosition('')
    setError(null)
  }, [open, section])

  const handleSave = async () => {
    if (!section || !title.trim()) return
    setSaving(true)
    setError(null)
    try {
      await updateSection(documentId, section.id, { title: title.trim(), content })
      toast.success('章节已修订（记录修订时间）')
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const handleSplit = async () => {
    if (!section) return
    const position = parseInt(splitPosition, 10)
    if (!Number.isInteger(position) || position < 1) {
      setError('请输入有效的拆分位置（字符序号）')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await splitSection(documentId, section.id, position)
      toast.success('章节已拆分')
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '拆分失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="编辑章节"
      description="手动修订会记录修订时间与修订人（manual），与 AI 解析内容区分"
      className="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-sm font-medium">章节标题</p>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">正文内容</p>
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={12}
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="rounded-md border bg-accent/30 p-3">
          <p className="mb-2 text-sm font-medium">拆分本章节</p>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              value={splitPosition}
              onChange={(event) => setSplitPosition(event.target.value)}
              placeholder="拆分位置（第 N 个字符处）"
              className="max-w-56"
            />
            <Button variant="outline" onClick={() => void handleSplit()} disabled={saving}>
              拆分
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            拆分后前半段保留在原文，后半段生成新章节「（续）」；两节均为人工修订标记
          </p>
        </div>

        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving || !title.trim()}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            保存修订
          </Button>
        </div>
      </div>
    </Modal>
  )
}
