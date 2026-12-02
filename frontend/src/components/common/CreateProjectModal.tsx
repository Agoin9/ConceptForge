import { Loader2 } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'

import { createProject, DEFAULT_USER_ID } from '@/api/projects'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Modal } from '@/components/ui/modal'
import { useToast } from '@/components/ui/toast'

interface CreateProjectModalProps {
  open: boolean
  onClose: () => void
  onCreated: () => void
}

/** 新建项目弹窗。 */
export function CreateProjectModal({ open, onClose, onCreated }: CreateProjectModalProps) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [type, setType] = useState('paper')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 每次打开时重置表单
  useEffect(() => {
    if (open) {
      setName('')
      setType('paper')
      setError(null)
      setSubmitting(false)
    }
  }, [open])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      await createProject({
        name: name.trim(),
        type: type.trim() || 'paper',
        user_id: DEFAULT_USER_ID,
      })
      toast.success('项目创建成功')
      onCreated()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="新建项目"
      description="创建项目后即可上传论文、构建交互式实验"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="project-name">项目名称</Label>
          <Input
            id="project-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="例如：基于图神经网络的蛋白质交互研究"
            autoFocus
            required
            maxLength={200}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="project-type">项目类型</Label>
          <Input
            id="project-type"
            value={type}
            onChange={(event) => setType(event.target.value)}
            placeholder="paper"
            maxLength={50}
          />
        </div>
        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" disabled={submitting || !name.trim()}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            创建
          </Button>
        </div>
      </form>
    </Modal>
  )
}
