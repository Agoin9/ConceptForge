import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { createRelation, updateRelation } from '@/api/concepts'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import type { Concept, ConceptRelation } from '@/types'

const RELATION_TYPES = [
  { value: 'prerequisite', label: '前置知识（A 是理解 B 的前提）' },
  { value: 'composition', label: '组成关系（A 是 B 的组成部分）' },
  { value: 'step', label: '步骤关系（A 之后执行 B）' },
  { value: 'related', label: '相关关系' },
]

interface RelationDialogProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  projectId: number
  /** 编辑模式：传入已有关系 */
  initial?: ConceptRelation | null
  /** 创建模式：连线选中的两个概念 */
  source?: Concept | null
  target?: Concept | null
}

/** 概念关系创建/编辑对话框。 */
export function RelationDialog({
  open,
  onClose,
  onSaved,
  projectId,
  initial,
  source,
  target,
}: RelationDialogProps) {
  const toast = useToast()
  const [relationType, setRelationType] = useState('related')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setRelationType(initial?.relation_type ?? 'related')
      setError(null)
    }
  }, [open, initial])

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      if (initial) {
        await updateRelation(initial.id, relationType)
        toast.success('关系类型已更新')
      } else if (source && target) {
        await createRelation(projectId, source.id, target.id, relationType)
        toast.success('关系已创建')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const sourceName = initial?.source_name ?? source?.name ?? '—'
  const targetName = initial?.target_name ?? target?.name ?? '—'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? '编辑关系' : '创建概念关系'}
      className="max-w-md"
    >
      <div className="space-y-4">
        <p className="rounded-md bg-accent/40 px-3 py-2 text-sm">
          {sourceName} <span className="text-muted-foreground">→</span> {targetName}
        </p>
        <div className="space-y-2">
          <Label>关系类型</Label>
          <select
            value={relationType}
            onChange={(event) => setRelationType(event.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {RELATION_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            保存
          </Button>
        </div>
      </div>
    </Modal>
  )
}
