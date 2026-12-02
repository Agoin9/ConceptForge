import { FlaskConical, Plus } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'

import { EmptyState } from '@/components/common/EmptyState'
import { Button } from '@/components/ui/button'
import type { Project } from '@/types'

/** 实验列表页：交互式实验（功能开发中，占位空状态）。 */
export default function ProjectExperimentsPage() {
  const { project } = useOutletContext<{ project: Project }>()

  return (
    <EmptyState
      icon={FlaskConical}
      title="暂无实验"
      description={`项目「${project.name}」尚未创建交互式实验。实验生成与配置功能正在开发中。`}
      action={
        <Button disabled>
          <Plus className="h-4 w-4" />
          新建实验
        </Button>
      }
    />
  )
}
