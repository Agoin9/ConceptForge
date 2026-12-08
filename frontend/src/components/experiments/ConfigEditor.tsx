import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { saveSpec } from '@/api/experiments'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import type { ExperimentDetail, UESDocument, UESParameter } from '@/types'

type TabKey = 'basic' | 'params' | 'steps'

interface ConfigEditorProps {
  open: boolean
  onClose: () => void
  experiment: ExperimentDetail
  onSaved: () => void
}

function emptyParam(): UESParameter {
  return {
    name: '',
    param_type: 'float',
    default: 0,
    min: null,
    max: null,
    step: null,
    options: null,
    unit: null,
    description: '',
  }
}

/** 实验配置编辑器：基本信息 / 参数管理 / 计算步骤，保存为新版本（人工修改）。 */
export function ConfigEditor({ open, onClose, experiment, onSaved }: ConfigEditorProps) {
  const toast = useToast()
  const [tab, setTab] = useState<TabKey>('basic')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [ues, setUes] = useState<UESDocument | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !experiment.spec) return
    const copy = structuredClone(experiment.spec)
    setUes(copy)
    setName(experiment.name)
    setDescription(copy.metadata.description ?? '')
    setNote('')
    setError(null)
    setTab('basic')
  }, [open, experiment])

  const updateParam = (index: number, patch: Partial<UESParameter>) => {
    setUes((prev) => {
      if (!prev) return prev
      const next = structuredClone(prev)
      next.parameters[index] = { ...next.parameters[index], ...patch }
      return next
    })
  }

  const handleSave = async () => {
    if (!ues) return
    if (ues.parameters.some((p) => !p.name.trim())) {
      setError('存在未命名的参数，请补齐参数名')
      return
    }
    setSaving(true)
    setError(null)
    const next = structuredClone(ues)
    next.metadata.description = description
    try {
      await saveSpec(experiment.id, next, note.trim() || '人工修改配置', name)
      toast.success('配置已保存为新版本（人工修改）')
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  if (!ues) return null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="编辑实验配置"
      description="保存后生成新版本并标注「人工修改」，可随时回退到历史版本"
      className="max-w-3xl"
    >
      <div className="space-y-4">
        {/* 标签页 */}
        <div className="flex gap-1 border-b">
          {(
            [
              { key: 'basic', label: '基本信息' },
              { key: 'params', label: `参数管理（${ues.parameters.length}）` },
              { key: 'steps', label: `计算步骤（${ues.computation.length}）` },
            ] as { key: TabKey; label: string }[]
          ).map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={cn(
                'border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                tab === item.key
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'basic' && (
          <div className="space-y-3">
            <div className="space-y-2">
              <p className="text-sm font-medium">实验名称</p>
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">实验描述</p>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          </div>
        )}

        {tab === 'params' && (
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {ues.parameters.map((param, index) => (
              <div key={index} className="grid grid-cols-[1fr_90px_repeat(4,70px)] items-center gap-1.5 text-xs">
                <Input
                  value={param.name}
                  placeholder="参数名"
                  onChange={(event) => updateParam(index, { name: event.target.value })}
                />
                <select
                  value={param.param_type}
                  onChange={(event) =>
                    updateParam(index, { param_type: event.target.value as UESParameter['param_type'] })
                  }
                  className="flex h-9 rounded-md border border-input bg-transparent px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {['float', 'int', 'bool', 'string', 'enum'].map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                <Input
                  value={String(param.default ?? '')}
                  placeholder="默认"
                  onChange={(event) =>
                    updateParam(index, {
                      default:
                        param.param_type === 'float' || param.param_type === 'int'
                          ? Number(event.target.value)
                          : event.target.value,
                    })
                  }
                />
                <Input
                  value={param.min != null ? String(param.min) : ''}
                  placeholder="min"
                  onChange={(event) =>
                    updateParam(index, { min: event.target.value === '' ? null : Number(event.target.value) })
                  }
                />
                <Input
                  value={param.max != null ? String(param.max) : ''}
                  placeholder="max"
                  onChange={(event) =>
                    updateParam(index, { max: event.target.value === '' ? null : Number(event.target.value) })
                  }
                />
                <Input
                  value={param.step != null ? String(param.step) : ''}
                  placeholder="step"
                  onChange={(event) =>
                    updateParam(index, { step: event.target.value === '' ? null : Number(event.target.value) })
                  }
                />
                <button
                  onClick={() =>
                    setUes((prev) =>
                      prev
                        ? { ...prev, parameters: prev.parameters.filter((_, i) => i !== index) }
                        : prev,
                    )
                  }
                  className="flex h-9 items-center justify-center rounded-md text-destructive transition-colors hover:bg-destructive/10"
                  title="删除参数"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setUes((prev) => (prev ? { ...prev, parameters: [...prev.parameters, emptyParam()] } : prev))}
            >
              <Plus className="h-3.5 w-3.5" />
              新增参数
            </Button>
          </div>
        )}

        {tab === 'steps' && (
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {ues.computation.map((step, index) => (
              <div key={step.id} className="rounded-md border p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{step.id}</span>
                  <Input
                    value={step.name}
                    className="h-7 flex-1 text-xs"
                    onChange={(event) =>
                      setUes((prev) => {
                        if (!prev) return prev
                        const next = structuredClone(prev)
                        next.computation[index].name = event.target.value
                        return next
                      })
                    }
                  />
                  <button
                    disabled={index === 0}
                    onClick={() =>
                      setUes((prev) => {
                        if (!prev) return prev
                        const next = structuredClone(prev)
                        const [item] = next.computation.splice(index, 1)
                        next.computation.splice(index - 1, 0, item)
                        return next
                      })
                    }
                    className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent disabled:opacity-30"
                    title="上移"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    disabled={index === ues.computation.length - 1}
                    onClick={() =>
                      setUes((prev) => {
                        if (!prev) return prev
                        const next = structuredClone(prev)
                        const [item] = next.computation.splice(index, 1)
                        next.computation.splice(index + 1, 0, item)
                        return next
                      })
                    }
                    className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent disabled:opacity-30"
                    title="下移"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      setUes((prev) =>
                        prev
                          ? { ...prev, computation: prev.computation.filter((_, i) => i !== index) }
                          : prev,
                      )
                    }
                    className="rounded-md p-1 text-destructive transition-colors hover:bg-destructive/10"
                    title="删除步骤"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  value={step.logic}
                  rows={4}
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  onChange={(event) =>
                    setUes((prev) => {
                      if (!prev) return prev
                      const next = structuredClone(prev)
                      next.computation[index].logic = event.target.value
                      return next
                    })
                  }
                />
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setUes((prev) => {
                  if (!prev) return prev
                  const next = structuredClone(prev)
                  next.computation.push({
                    id: `step_${next.computation.length + 1}`,
                    name: '新步骤',
                    inputs: [],
                    outputs: [],
                    logic: 'pass',
                    description: '人工新增步骤',
                  })
                  return next
                })
              }
            >
              <Plus className="h-3.5 w-3.5" />
              新增步骤
            </Button>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium">修改说明（版本备注）</p>
          <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder="如：修正学习率范围" />
        </div>

        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            保存为新版本
          </Button>
        </div>
      </div>
    </Modal>
  )
}
