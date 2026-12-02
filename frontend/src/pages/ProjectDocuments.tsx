import { FileText, Upload } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import type { Project } from '@/types'

/** 论文文档页：上传与解析（功能开发中，占位空状态）。 */
export default function ProjectDocumentsPage() {
  const { project } = useOutletContext<{ project: Project }>()

  return (
    <EmptyState
      icon={FileText}
      title="暂无论文文档"
      description={`项目「${project.name}」尚未上传论文文档。文档上传、解析与概念抽取功能正在开发中。`}
      action={
        <Button disabled>
          <Upload className="h-4 w-4" />
          上传论文
        </Button>
      }
    />
  )
}
