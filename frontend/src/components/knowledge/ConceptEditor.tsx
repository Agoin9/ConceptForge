import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { createConcept, updateConcept } from '@/api/concepts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import type { Concept } from '@/types'

const TYPE_OPTIONS = [
  { value: 'concept', label: '关键概念' },
  { value: 'problem', label: '核心问题' },
  { value: 'formula', label: '数学公式' },
  { value: 'algorithm', label: '算法步骤' },
  { value: 'parameter', label: '关键参数' },
  { value: 'io', label: '输入输出' },
]

interface ConceptEditorProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  projectId: number
  initial?: Concept | null // 传入则为编辑模式
}

/** 概念编辑器：新增（source_type=manual）/ 修订（含公式 LaTeX 修正）。 */
export function ConceptEditor({ open, onClose, onSaved, projectId, initial }: ConceptEditorProps) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [conceptType, setConceptType] = useState('concept')
  const [definition, setDefinition] = useState('')
  const [sourceQuote, setSourceQuote] = useState('')
  const [pageNum, setPageNum] = useState('1')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isFormula = conceptType === 'formula'

  useEffect(() => {
    if (!open) return
    setName(initial?.name ?? '')
    setConceptType(initial?.concept_type ?? 'concept')
    setDefinition(initial?.definition ?? '')
    setSourceQuote(initial?.source_quote ?? '')
    setPageNum(String(initial?.page_num ?? 1))
    setError(null)
  }, [open, initial])

  const handleSave = async () => {
    if (!name.trim()) {
      setError('请输入名称' + (isFormula ? '（公式内容，如 E = mc^2）' : ''))
      return
    }
    setSaving(true)
    setError(null)
    const payload = {
      name: name.trim(),
      concept_type: conceptType,
      definition: definition.trim() || null,
      source_quote: sourceQuote.trim(),
      page_num: parseInt(pageNum, 10) || 1,
    }
    try {
      if (initial) {
        await updateConcept(initial.id, payload)
        toast.success('概念已修订（标记为人工修订）')
      } else {
        await createConcept(projectId, payload)
        toast.success('概念已新增（标记为人工新增）')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? '编辑概念' : '新增概念'}
      description={
        isFormula
          ? '公式请用 LaTeX 或原文字符形式（如 E = mc^2、\\frac{a}{b}），保存后标记为人工修订'
          : '手动新增/修订的内容会标记为「人工」来源，与 AI 提取区分'
      }
      className="max-w-lg"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label>类型</Label>
            <select
              value={conceptType}
              onChange={(event) => setConceptType(event.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>页码</Label>
            <Input
              type="number"
              min={1}
              value={pageNum}
              onChange={(event) => setPageNum(event.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>{isFormula ? '公式内容' : '名称'}</Label>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={isFormula ? 'E = mc^2' : '概念名称'}
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <Label>{isFormula ? '变量说明' : '定义/解释'}</Label>
          <textarea
            value={definition}
            onChange={(event) => setDefinition(event.target.value)}
            rows={3}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            placeholder={isFormula ? '各变量含义、适用范围' : '一句话解释'}
          />
        </div>

        <div className="space-y-2">
          <Label>关联原文段落（可为空）</Label>
          <textarea
            value={sourceQuote}
            onChange={(event) => setSourceQuote(event.target.value)}
            rows={2}
            className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            placeholder="从论文原文逐字粘贴，用于溯源展示"
          />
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
